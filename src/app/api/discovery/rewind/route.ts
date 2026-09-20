import { NextResponse } from "next/server";
import { getAuth } from "@/lib/auth";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { rejectCrossSiteMutation, rejectRestrictedAccount } from "@/lib/request-security";
import { getTunuPlusStatus } from "@/lib/tunu-plus";

type RewindAction = "interest" | "pass";

export async function POST(request: Request) {
  const crossSite = rejectCrossSiteMutation(request);
  if (crossSite) return crossSite;

  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const env = await getCloudflareEnv();
  const restricted = await rejectRestrictedAccount(env.DB, session.user.id);
  if (restricted) return restricted;

  const plusStatus = await getTunuPlusStatus(env, session.user.id);
  if (!plusStatus.active) {
    return NextResponse.json({ error: "Rewind is a TUNU+ feature." }, { status: 403 });
  }

  const body = await request.json().catch(() => ({})) as {
    targetUserId?: string;
    action?: RewindAction;
  };
  const targetUserId = String(body.targetUserId || "");
  const action = body.action;

  if (!targetUserId || targetUserId === session.user.id || (action !== "interest" && action !== "pass")) {
    return NextResponse.json({ error: "Invalid rewind request." }, { status: 400 });
  }

  const latest = await env.DB.prepare(`
    SELECT MAX(created_at) AS created_at
    FROM (
      SELECT created_at FROM likes WHERE sender_id = ?
      UNION ALL
      SELECT created_at FROM passes WHERE sender_id = ?
    )
  `).bind(session.user.id, session.user.id).first<{ created_at: number | null }>();

  if (!latest?.created_at) {
    return NextResponse.json({ error: "There is no recent swipe to rewind." }, { status: 409 });
  }

  if (action === "pass") {
    const swipe = await env.DB.prepare(`
      SELECT created_at FROM passes
      WHERE sender_id = ? AND recipient_id = ?
      LIMIT 1
    `).bind(session.user.id, targetUserId).first<{ created_at: number }>();

    if (!swipe || swipe.created_at !== latest.created_at) {
      return NextResponse.json({ error: "Only your most recent swipe can be rewound." }, { status: 409 });
    }

    const conflictingLike = await env.DB.prepare(`
      SELECT 1 FROM likes WHERE sender_id = ? AND recipient_id = ? LIMIT 1
    `).bind(session.user.id, targetUserId).first();
    if (conflictingLike) {
      return NextResponse.json({ error: "That profile can no longer be rewound safely." }, { status: 409 });
    }

    await env.DB.prepare(`
      DELETE FROM passes WHERE sender_id = ? AND recipient_id = ?
    `).bind(session.user.id, targetUserId).run();

    return NextResponse.json({ ok: true, targetUserId, action });
  }

  const swipe = await env.DB.prepare(`
    SELECT created_at FROM likes
    WHERE sender_id = ? AND recipient_id = ?
    LIMIT 1
  `).bind(session.user.id, targetUserId).first<{ created_at: number }>();

  if (!swipe || swipe.created_at !== latest.created_at) {
    return NextResponse.json({ error: "Only your most recent swipe can be rewound." }, { status: 409 });
  }

  const [activeMatch, introduction] = await Promise.all([
    env.DB.prepare(`
      SELECT 1 FROM matches
      WHERE unmatched_at IS NULL
        AND ((user_a_id = ? AND user_b_id = ?) OR (user_a_id = ? AND user_b_id = ?))
      LIMIT 1
    `).bind(session.user.id, targetUserId, targetUserId, session.user.id).first(),
    env.DB.prepare(`
      SELECT 1 FROM introductions
      WHERE sender_id = ? AND recipient_id = ?
      LIMIT 1
    `).bind(session.user.id, targetUserId).first(),
  ]);

  if (activeMatch) {
    return NextResponse.json({ error: "A mutual match can’t be rewound. You’ll find them in Matches." }, { status: 409 });
  }
  if (introduction) {
    return NextResponse.json({ error: "A sent message can’t be rewound." }, { status: 409 });
  }

  await env.DB.prepare(`
    DELETE FROM likes WHERE sender_id = ? AND recipient_id = ?
  `).bind(session.user.id, targetUserId).run();

  return NextResponse.json({ ok: true, targetUserId, action });
}
