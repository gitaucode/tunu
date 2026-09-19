export type AdminRole = "moderator" | "admin";

export async function getAdminRole(db: D1Database, userId: string): Promise<AdminRole | null> {
  try {
    const row = await db.prepare(
      "SELECT role FROM admin_roles WHERE user_id = ? LIMIT 1",
    ).bind(userId).first<{ role: AdminRole }>();
    return row?.role || null;
  } catch {
    return null;
  }
}

export function canManageAccountStatus(role: AdminRole | null) {
  return role === "admin";
}


const ADMIN_HOST = "admin.jointunu.com";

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
