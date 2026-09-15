import { NextResponse } from "next/server";
import type { CloudflareEnv } from "@/lib/cloudflare";

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const RESTRICTED_STATUSES = new Set(["suspended", "banned", "deleted"]);

export function rejectCrossSiteMutation(request: Request) {
  if (!MUTATING_METHODS.has(request.method.toUpperCase())) return null;

  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite === "cross-site") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const origin = request.headers.get("origin");
  if (!origin) return null;

  let requestOrigin: string;
  try {
    requestOrigin = new URL(request.url).origin;
  } catch {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  if (origin !== requestOrigin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  return null;
}

/**
 * Returns a 403 NextResponse if the user's account is suspended, banned, or
 * deleted, and null otherwise. Call this after session auth and before any
 * write to the database.
 */
export async function rejectRestrictedAccount(
  db: CloudflareEnv["DB"],
  userId: string,
): Promise<NextResponse | null> {
  const row = await db
    .prepare("SELECT status FROM users WHERE id = ? LIMIT 1")
    .bind(userId)
    .first<{ status: string }>();
  if (row && RESTRICTED_STATUSES.has(row.status)) {
    return NextResponse.json(
      { error: "Your account is not active. Visit the app for more information." },
      { status: 403 },
    );
  }
  return null;
}
