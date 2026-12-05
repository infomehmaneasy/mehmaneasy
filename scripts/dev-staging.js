const { spawn } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const dotenv = require("dotenv");

const stagingHost = "oewyxbkcievhbfdpgrem.supabase.co";
const envPath = path.resolve(process.cwd(), ".env.staging.local");

if (!fs.existsSync(envPath)) {
  console.error("Create .env.staging.local with the staging Supabase credentials before running this command.");
  process.exit(1);
}

const config = dotenv.parse(fs.readFileSync(envPath));
let configuredHost;
try {
  configuredHost = new URL(config.NEXT_PUBLIC_SUPABASE_URL).hostname;
} catch {
  configuredHost = "";
}

if (configuredHost !== stagingHost) {
  console.error("Refusing to start: .env.staging.local must target the isolated mehmaneasy-staging project.");
  process.exit(1);
}

const required = ["NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "SUPABASE_SERVICE_ROLE_KEY"];
const missing = required.filter((name) => !config[name]?.trim());
const stagingEmailEnabled = config.STAGING_ALLOW_EMAILS === "true";
if (stagingEmailEnabled) {
  missing.push(...[
    "GMAIL_EMAIL",
    "GMAIL_OAUTH_CLIENT_ID",
    "GMAIL_OAUTH_CLIENT_SECRET",
    "GMAIL_OAUTH_REFRESH_TOKEN",
  ].filter((name) => !config[name]?.trim()));
}
if (missing.length) {
  console.error(`Add the staging values for ${missing.join(", ")} to .env.staging.local.`);
  process.exit(1);
}

if (process.argv.includes("--check")) {
  console.log("Staging environment is configured for mehmaneasy-staging.");
  process.exit(0);
}

const nextCli = path.resolve("node_modules/next/dist/bin/next");
const child = spawn(process.execPath, [nextCli, "dev", "--port", "3010"], {
  stdio: "inherit",
  env: {
    ...process.env,
    ...config,
    GMAIL_EMAIL: stagingEmailEnabled ? config.GMAIL_EMAIL : "",
    GMAIL_OAUTH_CLIENT_ID: stagingEmailEnabled ? config.GMAIL_OAUTH_CLIENT_ID : "",
    GMAIL_OAUTH_CLIENT_SECRET: stagingEmailEnabled ? config.GMAIL_OAUTH_CLIENT_SECRET : "",
    GMAIL_OAUTH_REFRESH_TOKEN: stagingEmailEnabled ? config.GMAIL_OAUTH_REFRESH_TOKEN : "",
  },
});

child.on("error", (error) => {
  console.error("Could not start the staging development server:", error.message);
  process.exitCode = 1;
});

child.on("exit", (code, signal) => {
  process.exitCode = code ?? (signal ? 1 : 0);
});
