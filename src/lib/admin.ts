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
