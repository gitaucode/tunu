import { NextResponse } from "next/server";
import { canManageAccountStatus, getAdminAccess, isAdminHostRequest } from "@/lib/admin";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { rejectCrossSiteMutation } from "@/lib/request-security";

const REPORT_STATUSES = new Set(["open", "reviewing", "resolved", "dismissed"]);
const USER_STATUSES = new Set(["active", "under_review", "suspended", "banned"]);

export async function POST(request: Request) {
  if (!isAdminHostRequest(request)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const crossSite = rejectCrossSiteMutation(request);
  if (crossSite) return crossSite;

  const env = await getCloudflareEnv();
  const access = await getAdminAccess(env.DB, request.headers, env);
  if (!access.ok) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { role, email: actorEmail } = access.identity;
  const body = await request.json().catch(() => ({})) as {
    action?: "report_status" | "user_status";
    reportId?: string;
    targetUserId?: string;
    status?: string;
    notes?: string;
  };

  const notes = String(body.notes || "").trim();
  if (notes.length > 500) {
    return NextResponse.json({ error: "Moderation notes must be under 500 characters." }, { status: 400 });
  }

  const now = Math.floor(Date.now() / 1000);

  if (body.action === "report_status") {
    const reportId = String(body.reportId || "");
    const status = String(body.status || "");
    if (!reportId || !REPORT_STATUSES.has(status)) {
      return NextResponse.json({ error: "Invalid report action." }, { status: 400 });
    }

    const report = await env.DB.prepare(
      "SELECT id, reported_user_id FROM reports WHERE id = ? LIMIT 1",
    ).bind(reportId).first<{ id: string; reported_user_id: string }>();
    if (!report) return NextResponse.json({ error: "Report not found." }, { status: 404 });

    await env.DB.batch([
      env.DB.prepare("UPDATE reports SET status = ?, updated_at = ? WHERE id = ?")
        .bind(status, now, reportId),
      env.DB.prepare(`
        INSERT INTO moderation_actions
          (id, actor_user_id, actor_email, target_user_id, report_id, action, notes, metadata_json, created_at)
        VALUES (?, NULL, ?, ?, ?, 'report_status', ?, ?, ?)
      `).bind(
        crypto.randomUUID(),
        actorEmail,
        report.reported_user_id,
        reportId,
        notes || null,
        JSON.stringify({ status }),
        now,
      ),
    ]);

    return NextResponse.json({ ok: true });
  }

  if (body.action === "user_status") {
    if (!canManageAccountStatus(role)) {
      return NextResponse.json({ error: "Only TUNU admins can change account status." }, { status: 403 });
    }

    const targetUserId = String(body.targetUserId || "");
    const status = String(body.status || "");
    if (!targetUserId || !USER_STATUSES.has(status)) {
      return NextResponse.json({ error: "Invalid account action." }, { status: 400 });
    }

    const target = await env.DB.prepare("SELECT id, status FROM users WHERE id = ? LIMIT 1")
      .bind(targetUserId)
      .first<{ id: string; status: string }>();
    if (!target) return NextResponse.json({ error: "Member not found." }, { status: 404 });

    const statements = [
      env.DB.prepare("UPDATE users SET status = ?, updated_at = ? WHERE id = ?")
        .bind(status, now, targetUserId),
      env.DB.prepare(`
        INSERT INTO moderation_actions
          (id, actor_user_id, actor_email, target_user_id, action, notes, metadata_json, created_at)
        VALUES (?, NULL, ?, ?, 'user_status', ?, ?, ?)
      `).bind(
        crypto.randomUUID(),
        actorEmail,
        targetUserId,
        notes || null,
        JSON.stringify({ from: target.status, to: status }),
        now,
      ),
    ];

    if (status === "suspended" || status === "banned") {
      statements.push(
        env.DB.prepare('DELETE FROM "session" WHERE "userId" = ?').bind(targetUserId),
      );
    }

    await env.DB.batch(statements);
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Unsupported moderation action." }, { status: 400 });
}
