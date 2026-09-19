import type { CloudflareEnv } from "@/lib/cloudflare";

type HeaderReader = Pick<Headers, "get">;

export type AdminRole = "moderator" | "admin";

export type AdminIdentity = {
  email: string;
  role: AdminRole;
  displayName: string | null;
};

type AccessJwtHeader = {
  alg?: string;
  kid?: string;
};

type AccessJwtPayload = {
  aud?: string | string[];
  email?: string;
  exp?: number;
  iss?: string;
  nbf?: number;
};

type AccessCheck =
  | { ok: true; identity: AdminIdentity }
  | { ok: false; reason: "missing_config" | "missing_token" | "invalid_token" }
  | { ok: false; reason: "not_admin"; email: string };

type AccessJwk = JsonWebKey & { kid?: string };

const ADMIN_HOST = "admin.jointunu.com";
const jwksCache = new Map<string, Promise<AccessJwk[]>>();

function normalizeUrl(value: string) {
  return value.trim().replace(/\/+$/, "");
}

function decodeBase64Url(value: string) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - normalized.length % 4) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

function decodeJson<T>(value: string): T {
  return JSON.parse(new TextDecoder().decode(decodeBase64Url(value))) as T;
}

async function getAccessKeys(teamDomain: string) {
  let cached = jwksCache.get(teamDomain);
  if (!cached) {
    cached = fetch(`${teamDomain}/cdn-cgi/access/certs`, {
      headers: { Accept: "application/json" },
    }).then(async (response) => {
      if (!response.ok) throw new Error("Could not load Cloudflare Access signing keys.");
      const body = await response.json() as { keys?: AccessJwk[] };
      if (!Array.isArray(body.keys) || body.keys.length === 0) {
        throw new Error("Cloudflare Access returned no signing keys.");
      }
      return body.keys;
    });
    jwksCache.set(teamDomain, cached);
  }
  return cached;
}

async function verifyAccessJwt(headers: HeaderReader, env: CloudflareEnv) {
  const teamDomain = env.CF_ACCESS_TEAM_DOMAIN?.trim();
  const audience = env.CF_ACCESS_AUD?.trim();
  if (!teamDomain || !audience) {
    return { ok: false as const, reason: "missing_config" as const };
  }

  const token = headers.get("cf-access-jwt-assertion")?.trim();
  if (!token) {
    if (process.env.NODE_ENV !== "production") {
      const localEmail = headers.get("x-tunu-admin-email")?.trim().toLowerCase();
      if (localEmail) return { ok: true as const, email: localEmail };
    }
    return { ok: false as const, reason: "missing_token" as const };
  }

  try {
    const parts = token.split(".");
    if (parts.length !== 3) {
      return { ok: false as const, reason: "invalid_token" as const };
    }

    const [encodedHeader, encodedPayload, encodedSignature] = parts;
    const jwtHeader = decodeJson<AccessJwtHeader>(encodedHeader);
    const payload = decodeJson<AccessJwtPayload>(encodedPayload);
    if (jwtHeader.alg !== "RS256" || !jwtHeader.kid) {
      return { ok: false as const, reason: "invalid_token" as const };
    }

    const normalizedTeamDomain = normalizeUrl(teamDomain);
    if (payload.iss !== normalizedTeamDomain) {
      return { ok: false as const, reason: "invalid_token" as const };
    }

    const audiences = Array.isArray(payload.aud) ? payload.aud : payload.aud ? [payload.aud] : [];
    if (!audiences.includes(audience)) {
      return { ok: false as const, reason: "invalid_token" as const };
    }

    const now = Math.floor(Date.now() / 1000);
    if (!payload.exp || payload.exp <= now || (payload.nbf && payload.nbf > now + 30)) {
      return { ok: false as const, reason: "invalid_token" as const };
    }

    const email = payload.email?.trim().toLowerCase();
    if (!email || !email.includes("@")) {
      return { ok: false as const, reason: "invalid_token" as const };
    }

    const keys = await getAccessKeys(normalizedTeamDomain);
    const jwk = keys.find((key) => key.kid === jwtHeader.kid);
    if (!jwk) {
      jwksCache.delete(normalizedTeamDomain);
      return { ok: false as const, reason: "invalid_token" as const };
    }

    const publicKey = await crypto.subtle.importKey(
      "jwk",
      jwk,
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
      false,
      ["verify"],
    );
    const valid = await crypto.subtle.verify(
      "RSASSA-PKCS1-v1_5",
      publicKey,
      decodeBase64Url(encodedSignature),
      new TextEncoder().encode(`${encodedHeader}.${encodedPayload}`),
    );
    if (!valid) {
      return { ok: false as const, reason: "invalid_token" as const };
    }

    return { ok: true as const, email };
  } catch (error) {
    console.error("TUNU admin Access JWT verification failed", error);
    return { ok: false as const, reason: "invalid_token" as const };
  }
}

export async function getAdminAccess(
  db: D1Database,
  headers: HeaderReader,
  env: CloudflareEnv,
): Promise<AccessCheck> {
  const access = await verifyAccessJwt(headers, env);
  if (!access.ok) return access;

  const account = await db.prepare(`
    SELECT email, role, display_name
    FROM admin_accounts
    WHERE lower(email) = lower(?) AND disabled_at IS NULL
    LIMIT 1
  `).bind(access.email).first<{
    email: string;
    role: AdminRole;
    display_name: string | null;
  }>();

  if (!account) {
    return { ok: false, reason: "not_admin", email: access.email };
  }

  return {
    ok: true,
    identity: {
      email: account.email.toLowerCase(),
      role: account.role,
      displayName: account.display_name || null,
    },
  };
}

export function canManageAccountStatus(role: AdminRole | null) {
  return role === "admin";
}

export function isAdminHostname(hostname: string) {
  const normalized = hostname.trim().toLowerCase().split(":")[0];
  return normalized === ADMIN_HOST || normalized === "localhost" || normalized === "127.0.0.1";
}

export function isAdminHostRequest(request: Request) {
  try {
    return isAdminHostname(new URL(request.url).hostname);
  } catch {
    return false;
  }
}
