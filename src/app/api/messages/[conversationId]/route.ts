import { NextResponse } from "next/server";
import { getAuth } from "@/lib/auth";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { tryCreateNotification } from "@/lib/notifications";
import { rejectCrossSiteMutation, rejectRestrictedAccount } from "@/lib/request-security";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ conversationId: string }> },
) {
  const crossSite = rejectCrossSiteMutation(request);
  if (crossSite) return crossSite;

  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const env = await getCloudflareEnv();
  const restricted = await rejectRestrictedAccount(env.DB, session.user.id);
  if (restricted) return restricted;

  const { conversationId } = await params;
  const body = await request.json().catch(() => ({})) as { body?: string };
  const text = String(body.body || "").trim();
  if (!text || text.length > 2000) {
    return NextResponse.json({ error: "Messages must be between 1 and 2000 characters." }, { status: 400 });
  }

  const conversation = await env.DB.prepare(`
    SELECT
      c.id,
      CASE WHEN m.user_a_id = ? THEN m.user_b_id ELSE m.user_a_id END AS recipient_id
    FROM conversations c
    JOIN matches m ON m.id = c.match_id
    WHERE c.id = ?
      AND m.unmatched_at IS NULL
      AND (m.user_a_id = ? OR m.user_b_id = ?)
    LIMIT 1
  `).bind(session.user.id, conversationId, session.user.id, session.user.id)
    .first<{ id: string; recipient_id: string }>();

  if (!conversation) {
    return NextResponse.json({ error: "Conversation not found." }, { status: 404 });
  }

  const now = Math.floor(Date.now() / 1000);
  const messageId = crypto.randomUUID();
  await env.DB.batch([
    env.DB.prepare(`
      INSERT INTO messages (id, conversation_id, sender_id, body, created_at)
      VALUES (?, ?, ?, ?, ?)
    `).bind(messageId, conversationId, session.user.id, text, now),
    env.DB.prepare("UPDATE conversations SET last_message_at = ? WHERE id = ?")
      .bind(now, conversationId),
  ]);

  // Message is committed — notification failure must not cause a 500 or
  // encourage a retry that would insert a duplicate message row.
  await tryCreateNotification(env, {
    userId: conversation.recipient_id,
    type: "message",
    payload: { conversationId, senderId: session.user.id, messageId },
    createdAt: now,
  });

  return NextResponse.json({ ok: true, messageId });
}

export async function PATCH(request: Request, { params }: { params: Promise<{ conversationId: string }> }) {
  const crossSite = rejectCrossSiteMutation(request);
  if (crossSite) return crossSite;

  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { conversationId } = await params;
  const env = await getCloudflareEnv();
  const conversation = await env.DB.prepare("SELECT c.id FROM conversations c JOIN matches m ON m.id=c.match_id WHERE c.id=? AND m.unmatched_at IS NULL AND (m.user_a_id=? OR m.user_b_id=?)").bind(conversationId, session.user.id, session.user.id).first();
  if (!conversation) return NextResponse.json({ error: "Conversation not found." }, { status: 404 });
  const now = Math.floor(Date.now() / 1000);
  await env.DB.batch([
    env.DB.prepare("UPDATE messages SET read_at=? WHERE conversation_id=? AND sender_id<>? AND read_at IS NULL AND deleted_at IS NULL").bind(now, conversationId, session.user.id),
    env.DB.prepare("UPDATE notifications SET read_at=? WHERE user_id=? AND type='message' AND read_at IS NULL AND json_extract(payload_json,'$.conversationId')=?").bind(now, session.user.id, conversationId),
  ]);
  return NextResponse.json({ ok: true });
}
