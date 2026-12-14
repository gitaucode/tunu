import { apiV1Error } from "@/lib/api-v1";
import { getAuth } from "@/lib/auth";
import { getCloudflareEnv } from "@/lib/cloudflare";

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const RESTRICTED_STATUSES = new Set(["suspended", "banned", "deleted"]);

export const TUNU_NATIVE_CLIENT_HEADER = "x-tunu-client";
export const TUNU_NATIVE_CLIENT_VALUE = "native";

export function isNativeApiV1Request(request: Request) {
  const client = request.headers.get(TUNU_NATIVE_CLIENT_HEADER);
  const fetchSite = request.headers.get("sec-fetch-site");

  return client === TUNU_NATIVE_CLIENT_VALUE && !fetchSite;
}

export function rejectApiV1Mutation(request: Request) {
  if (!MUTATING_METHODS.has(request.method.toUpperCase())) return null;

  if (isNativeApiV1Request(request)) {
    return null;
  }

  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite === "cross-site") {
    return apiV1Error("FORBIDDEN", "Cross-site mutation is not allowed.", 403);
  }

  const origin = request.headers.get("origin");
  if (!origin) {
    return apiV1Error("FORBIDDEN", "A trusted request origin is required.", 403);
  }

  let requestOrigin: string;
  try {
    requestOrigin = new URL(request.url).origin;
  } catch {
    return apiV1Error("FORBIDDEN", "Request origin could not be verified.", 403);
  }

  if (origin !== requestOrigin) {
    return apiV1Error("FORBIDDEN", "Cross-origin mutation is not allowed.", 403);
  }

  return null;
}

export async function authenticateApiV1Request(request: Request) {
  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session) {
    return {
      ok: false as const,
      response: apiV1Error("UNAUTHORIZED", "Authentication is required.", 401),
    };
  }

  const env = await getCloudflareEnv();
  const account = await env.DB.prepare(
    "SELECT status FROM users WHERE id = ? LIMIT 1",
  ).bind(session.user.id).first<{ status: string }>();

  if (!account) return { ok: false as const, response: apiV1Error('UNAUTHORIZED', 'Please log in again.', 401) };

  if (account?.status && RESTRICTED_STATUSES.has(account.status)) {
    return {
      ok: false as const,
      response: apiV1Error("ACCOUNT_RESTRICTED", "This account is not active.", 403),
    };
  }

  return {
    ok: true as const,
    session,
    env,
    client: isNativeApiV1Request(request) ? "native" as const : "web" as const,
  };
}
