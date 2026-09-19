import { NextResponse } from "next/server";
import { tryTrackEvent } from "@/lib/analytics";
import { getAuth } from "@/lib/auth";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { tryCreateNotification } from "@/lib/notifications";
import { rejectCrossSiteMutation, rejectRestrictedAccount } from "@/lib/request-security";

async function getConversation(db: D1Database, userId: string, conversationId: string) {
  return db.prepare(`
    SELECT
      c.id,
      CASE WHEN m.user_a_id = ? THEN m.user_b_id ELSE m.user_a_id END AS recipient_id
    FROM conversations c
    JOIN matches m ON m.id = c.match_id
    WHERE c.id = ?
      AND m.unmatched_at IS NULL
      AND (m.user_a_id = ? OR m.user_b_id = ?)
    LIMIT 1
  `).bind(userId, conversationId, userId, userId)
    .first<{ id: string; recipient_id: string }>();
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ conversationId: string }> },
) {
  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { conversationId } = await params;
  const env = await getCloudflareEnv();
  const conversation = await getConversation(env.DB, session.user.id, conversationId);
  if (!conversation) return NextResponse.json({ error: "Conversation not found." }, { status: 404 });

  const now = Math.floor(Date.now() / 1000);
  const [messageRows, typing] = await Promise.all([
    env.DB.prepare(`
      SELECT id, sender_id, body, created_at, read_at
      FROM messages
      WHERE conversation_id = ? AND deleted_at IS NULL
      ORDER BY created_at DESC
      LIMIT 200
    `).bind(conversationId).all<{ id: string; sender_id: string; body: string; created_at: number; read_at: number | null }>(),
    env.DB.prepare(`
      SELECT 1
      FROM conversation_typing
      WHERE conversation_id = ? AND user_id = ? AND expires_at > ?
      LIMIT 1
    `).bind(conversationId, conversation.recipient_id, now).first(),
  ]);

  return NextResponse.json(
    { messages: messageRows.results.reverse(), typing: Boolean(typing) },
    { headers: { "Cache-Control": "no-store" } },
  );
}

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
  const body = await request.json().catch(() => ({})) as { body?: string; clientMessageId?: string };
  const text = String(body.body || "").trim();
  const clientMessageId = String(body.clientMessageId || "").trim();
  if (!text || text.length > 2000) {
    return NextResponse.json({ error: "Messages must be between 1 and 2000 characters." }, { status: 400 });
  }
  if (clientMessageId && !/^[0-9a-f-]{36}$/i.test(clientMessageId)) {
    return NextResponse.json({ error: "Invalid message id." }, { status: 400 });
  }

  const conversation = await getConversation(env.DB, session.user.id, conversationId);
  if (!conversation) return NextResponse.json({ error: "Conversation not found." }, { status: 404 });

  const now = Math.floor(Date.now() / 1000);
  const messageId = clientMessageId || crypto.randomUUID();
  const existing = await env.DB.prepare(`
    SELECT id FROM messages
    WHERE id = ? AND conversation_id = ? AND sender_id = ?
    LIMIT 1
  `).bind(messageId, conversationId, session.user.id).first<{ id: string }>();

  if (!existing) {
    await env.DB.batch([
      env.DB.prepare(`
        INSERT INTO messages (id, conversation_id, sender_id, body, created_at)
        VALUES (?, ?, ?, ?, ?)
      `).bind(messageId, conversationId, session.user.id, text, now),
      env.DB.prepare("UPDATE conversations SET last_message_at = ? WHERE id = ?")
        .bind(now, conversationId),
      env.DB.prepare("DELETE FROM conversation_typing WHERE conversation_id = ? AND user_id = ?")
        .bind(conversationId, session.user.id),
    ]);

    await tryCreateNotification(env, {
      userId: conversation.recipient_id,
      type: "message",
      payload: { conversationId, senderId: session.user.id, messageId },
      createdAt: now,
    });
    await tryTrackEvent(env, {
      userId: session.user.id,
      name: "first_message_sent",
      dedupeKey: `first_message_sent:${session.user.id}`,
      createdAt: now,
    });
  }

  return NextResponse.json({ ok: true, messageId, createdAt: now });
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ conversationId: string }> },
) {
  const crossSite = rejectCrossSiteMutation(request);
  if (crossSite) return crossSite;

  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { conversationId } = await params;
  const env = await getCloudflareEnv();
  const conversation = await getConversation(env.DB, session.user.id, conversationId);
  if (!conversation) return NextResponse.json({ error: "Conversation not found." }, { status: 404 });

  const body = await request.json().catch(() => ({})) as { typing?: boolean };
  if (body.typing) {
    const expiresAt = Math.floor(Date.now() / 1000) + 5;
    await env.DB.prepare(`
      INSERT INTO conversation_typing (conversation_id, user_id, expires_at)
      VALUES (?, ?, ?)
      ON CONFLICT(conversation_id, user_id)
      DO UPDATE SET expires_at = excluded.expires_at
    `).bind(conversationId, session.user.id, expiresAt).run();
  } else {
    await env.DB.prepare("DELETE FROM conversation_typing WHERE conversation_id = ? AND user_id = ?")
      .bind(conversationId, session.user.id).run();
  }

  return NextResponse.json({ ok: true });
}

export async function PATCH(request: Request, { params }: { params: Promise<{ conversationId: string }> }) {
  const crossSite = rejectCrossSiteMutation(request);
  if (crossSite) return crossSite;

  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { conversationId } = await params;
  const env = await getCloudflareEnv();
  const conversation = await getConversation(env.DB, session.user.id, conversationId);
  if (!conversation) return NextResponse.json({ error: "Conversation not found." }, { status: 404 });
  const now = Math.floor(Date.now() / 1000);
  await env.DB.batch([
    env.DB.prepare("UPDATE messages SET read_at=? WHERE conversation_id=? AND sender_id<>? AND read_at IS NULL AND deleted_at IS NULL").bind(now, conversationId, session.user.id),
    env.DB.prepare("UPDATE notifications SET read_at=? WHERE user_id=? AND type='message' AND read_at IS NULL AND json_extract(payload_json,'$.conversationId')=?").bind(now, session.user.id, conversationId),
  ]);
  return NextResponse.json({ ok: true });
}
