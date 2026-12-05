import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const SUPABASE_AUTH_UNAVAILABLE_CODE = "SUPABASE_AUTH_UNAVAILABLE";
const SUPABASE_AUTH_UNAVAILABLE_MESSAGE =
  "Authentication is temporarily unavailable. Please try again.";
let authVerifierClient;
let authVerifierConfiguration;

function fetchSupabaseNoStore(input, init = {}) {
  return fetch(input, { ...init, cache: "no-store" });
}

function getAuthVerifierClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    throw new Error("Supabase URL and publishable key are not configured.");
  }

  const configuration = `${url}\n${key}`;
  if (authVerifierClient && authVerifierConfiguration === configuration) {
    return authVerifierClient;
  }

  authVerifierConfiguration = configuration;
  authVerifierClient = createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  return authVerifierClient;
}

function isTransientAuthError(error) {
  const status = Number(error?.status);
  return status === 0 || status >= 500 ||
    (error instanceof TypeError && /fetch|network|connection|timeout/i.test(error.message));
}

function isInvalidAuthTokenError(error) {
  return error?.status === 401 ||
    error?.name === "AuthInvalidJwtError" ||
    error?.code === "bad_jwt";
}

export function getSupabaseForRequest(req) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    throw new Error("Supabase URL and publishable key are not configured.");
  }

  const authorization = req.headers.get("authorization");
  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: {
      headers: authorization ? { Authorization: authorization } : {},
      fetch: fetchSupabaseNoStore,
    },
  });
}

export async function getAuthenticatedSupabaseUser(req) {
  const authorization = req.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) return null;

  const token = authorization.slice(7);
  const verifier = getAuthVerifierClient();
  let result;
  let thrownError;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      result = await verifier.auth.getClaims(token);
      thrownError = null;
    } catch (error) {
      thrownError = error;
    }

    const error = thrownError || result?.error;
    if (!error || !isTransientAuthError(error) || attempt === 1) break;
  }

  const error = thrownError || result?.error;
  if (error) {
    console.error("Supabase user verification failed:", {
      code: error.code,
      status: error.status,
      name: error.name,
    });
    if (isInvalidAuthTokenError(error)) return null;
    if (!isTransientAuthError(error)) throw error;
    const unavailableError = new Error(SUPABASE_AUTH_UNAVAILABLE_MESSAGE);
    unavailableError.code = SUPABASE_AUTH_UNAVAILABLE_CODE;
    throw unavailableError;
  }

  const claims = result?.data?.claims;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/+$/, "");
  const audiences = Array.isArray(claims?.aud) ? claims.aud : [claims?.aud];
  if (
    !claims ||
    typeof claims.sub !== "string" ||
    claims.iss !== `${url}/auth/v1` ||
    !audiences.includes("authenticated") ||
    claims.role !== "authenticated"
  ) {
    return null;
  }

  return {
    id: claims.sub,
    email: typeof claims.email === "string" ? claims.email : null,
  };
}

export function getSupabaseAuthUnavailableResponse(error) {
  if (error?.code !== SUPABASE_AUTH_UNAVAILABLE_CODE) return null;
  return NextResponse.json(
    { error: SUPABASE_AUTH_UNAVAILABLE_MESSAGE },
    { status: 503 }
  );
}

export function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error("Configure SUPABASE_SERVICE_ROLE_KEY for server calendar operations.");
  }
  return createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { fetch: fetchSupabaseNoStore },
  });
}

export async function getAdminSupabaseContext(req) {
  const supabase = getSupabaseForRequest(req);
  let user;
  try {
    user = await getAuthenticatedSupabaseUser(req);
  } catch (error) {
    if (error?.code === SUPABASE_AUTH_UNAVAILABLE_CODE) {
      return { error: SUPABASE_AUTH_UNAVAILABLE_MESSAGE, status: 503 };
    }
    throw error;
  }
  if (!user) return { error: "Admin access required.", status: 403 };

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();
  if (error) throw error;
  if (profile?.role !== "admin") return { error: "Admin access required.", status: 403 };
  return { supabase, user, profile };
}
