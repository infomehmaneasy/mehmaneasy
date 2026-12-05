import { randomUUID } from "node:crypto";

const TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
const SEND_ENDPOINT = "https://gmail.googleapis.com/gmail/v1/users/me/messages/send";
const REQUIRED_SETTINGS = [
  "GMAIL_EMAIL",
  "GMAIL_OAUTH_CLIENT_ID",
  "GMAIL_OAUTH_CLIENT_SECRET",
  "GMAIL_OAUTH_REFRESH_TOKEN",
];

let cachedAccessToken = "";
let cachedTokenExpiresAt = 0;
let cachedCredentialFingerprint = "";
let accessTokenRequest;

function createGmailError(code) {
  const error = new Error("Gmail API request failed.");
  error.name = "GmailApiError";
  error.code = code;
  return error;
}

function getGmailSettings() {
  const settings = Object.fromEntries(
    REQUIRED_SETTINGS.map((name) => [name, process.env[name]?.trim() || ""])
  );
  const missing = REQUIRED_SETTINGS.filter((name) => !settings[name]);
  if (missing.length) {
    const error = createGmailError("GMAIL_API_NOT_CONFIGURED");
    error.message = `Configure ${missing.join(", ")} to send Gmail notifications.`;
    throw error;
  }
  return settings;
}

export function isGmailApiConfigured() {
  return REQUIRED_SETTINGS.every((name) => process.env[name]?.trim());
}

async function getAccessToken(settings) {
  const fingerprint = [
    settings.GMAIL_OAUTH_CLIENT_ID,
    settings.GMAIL_OAUTH_CLIENT_SECRET,
    settings.GMAIL_OAUTH_REFRESH_TOKEN,
  ].join("\n");
  if (fingerprint !== cachedCredentialFingerprint) {
    cachedAccessToken = "";
    cachedTokenExpiresAt = 0;
    cachedCredentialFingerprint = fingerprint;
  }
  if (cachedAccessToken && Date.now() < cachedTokenExpiresAt) return cachedAccessToken;
  if (accessTokenRequest) return accessTokenRequest;

  accessTokenRequest = (async () => {
    const body = new URLSearchParams({
      client_id: settings.GMAIL_OAUTH_CLIENT_ID,
      client_secret: settings.GMAIL_OAUTH_CLIENT_SECRET,
      refresh_token: settings.GMAIL_OAUTH_REFRESH_TOKEN,
      grant_type: "refresh_token",
    });
    const response = await fetch(TOKEN_ENDPOINT, {
      method: "POST",
      cache: "no-store",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok || typeof payload?.access_token !== "string") {
      throw createGmailError(`GMAIL_OAUTH_HTTP_${response.status}`);
    }

    cachedAccessToken = payload.access_token;
    cachedTokenExpiresAt = Date.now() + Math.max(0, Number(payload.expires_in || 0) - 60) * 1000;
    return cachedAccessToken;
  })();

  try {
    return await accessTokenRequest;
  } finally {
    accessTokenRequest = null;
  }
}

function cleanHeader(value) {
  return String(value ?? "").replace(/[\r\n]+/g, " ").trim();
}

function encodeSubject(value) {
  const subject = cleanHeader(value);
  if (/^[\x20-\x7e]*$/.test(subject)) return subject;
  return `=?UTF-8?B?${Buffer.from(subject, "utf8").toString("base64")}?=`;
}

function encodeMimeBody(value) {
  const encoded = Buffer.from(String(value ?? ""), "utf8").toString("base64");
  return encoded.match(/.{1,76}/g)?.join("\r\n") || "";
}

function createMimeMessage({ from, to, replyTo, subject, text, html }) {
  const boundary = `----mehmaan-easy-${randomUUID()}`;
  const headers = [
    `From: Mehmaan Easy <${cleanHeader(from)}>`,
    `To: ${cleanHeader(to)}`,
    ...(replyTo ? [`Reply-To: ${cleanHeader(replyTo)}`] : []),
    `Subject: ${encodeSubject(subject)}`,
    "MIME-Version: 1.0",
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
  ];
  const parts = [
    `--${boundary}`,
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    encodeMimeBody(text),
    `--${boundary}`,
    "Content-Type: text/html; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    encodeMimeBody(html),
    `--${boundary}--`,
    "",
  ];
  return `${headers.join("\r\n")}\r\n\r\n${parts.join("\r\n")}`;
}

export async function sendGmailMessage(message) {
  const settings = getGmailSettings();
  const accessToken = await getAccessToken(settings);
  const raw = Buffer.from(createMimeMessage({
    ...message,
    from: settings.GMAIL_EMAIL,
  }), "utf8").toString("base64url");
  const response = await fetch(SEND_ENDPOINT, {
    method: "POST",
    cache: "no-store",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ raw }),
  });
  if (!response.ok) {
    throw createGmailError(`GMAIL_API_HTTP_${response.status}`);
  }
  return response.json();
}
