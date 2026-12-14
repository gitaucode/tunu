import { getCloudflareContext } from "@opennextjs/cloudflare";
import type { CloudflareEnv } from "@/lib/cloudflare";
import { sendTunuEmail } from "@/lib/email";
import { sendNativePush } from '@/lib/native-push';

export type TunuNotificationType = "like" | "introduction" | "match" | "message";

type NotificationInput = {
  userId: string;
  type: TunuNotificationType;
  payload?: Record<string, unknown>;
  createdAt?: number;
};

type PushSubscriptionRow = {
  endpoint: string;
};

type DeliverySettings = {
  push_matches?: number;
  push_messages?: number;
  push_likes?: number;
  push_introductions?: number;
  email_activity?: number;
};

function base64UrlEncode(input: ArrayBuffer | Uint8Array | string) {
  const bytes = typeof input === "string"
    ? new TextEncoder().encode(input)
    : input instanceof Uint8Array
      ? input
      : new Uint8Array(input);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function base64UrlDecode(value: string) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - normalized.length % 4) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function getDeliverySettings(env: CloudflareEnv, userId: string) {
  try {
    return await env.DB.prepare(`
      SELECT push_matches, push_messages, push_likes, push_introductions, email_activity
      FROM user_settings WHERE user_id = ? LIMIT 1
    `).bind(userId).first<DeliverySettings>();
  } catch {
    try {
      return await env.DB.prepare(`
        SELECT push_matches, push_messages, push_likes, push_introductions
        FROM user_settings WHERE user_id = ? LIMIT 1
      `).bind(userId).first<DeliverySettings>();
    } catch {
      return await env.DB.prepare(`
        SELECT push_matches, push_messages
        FROM user_settings WHERE user_id = ? LIMIT 1
      `).bind(userId).first<DeliverySettings>();
    }
  }
}

async function createVapidToken(endpoint: string, env: CloudflareEnv) {
  const publicKey = env.VAPID_PUBLIC_KEY?.trim();
  const privateKey = env.VAPID_PRIVATE_KEY?.trim();
  if (!publicKey || !privateKey) return null;

  const publicBytes = base64UrlDecode(publicKey);
  const privateBytes = base64UrlDecode(privateKey);
  if (publicBytes.length !== 65 || publicBytes[0] !== 4 || privateBytes.length !== 32) return null;

  const x = base64UrlEncode(publicBytes.slice(1, 33));
  const y = base64UrlEncode(publicBytes.slice(33, 65));
  const d = base64UrlEncode(privateBytes);
  const signingKey = await crypto.subtle.importKey(
    "jwk",
    { kty: "EC", crv: "P-256", x, y, d, ext: true, key_ops: ["sign"] },
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"],
  );

  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ typ: "JWT", alg: "ES256" }));
  const claims = base64UrlEncode(JSON.stringify({
    aud: new URL(endpoint).origin,
    exp: now + 12 * 60 * 60,
    sub: env.VAPID_SUBJECT?.trim() || "mailto:support@jointunu.com",
  }));
  const unsigned = `${header}.${claims}`;
  const signature = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    signingKey,
    new TextEncoder().encode(unsigned),
  );
  return `${unsigned}.${base64UrlEncode(signature)}`;
}

async function pushAllowed(env: CloudflareEnv, userId: string, type: TunuNotificationType) {
  const settings = await getDeliverySettings(env, userId);
  if (type === "match") return settings?.push_matches !== 0;
  if (type === "message") return settings?.push_messages !== 0;
  if (type === "like") return settings?.push_likes !== 0;
  if (type === "introduction") return settings?.push_introductions !== 0;
  return false;
}

async function sendPushNotification(env: CloudflareEnv, userId: string, type: TunuNotificationType) {
  if (!env.VAPID_PUBLIC_KEY?.trim() || !env.VAPID_PRIVATE_KEY?.trim()) return;
  if (!(await pushAllowed(env, userId, type))) return;

  let subscriptions: PushSubscriptionRow[] = [];
  try {
    const result = await env.DB.prepare(`
      SELECT endpoint FROM push_subscriptions WHERE user_id = ? ORDER BY updated_at DESC LIMIT 8
    `).bind(userId).all<PushSubscriptionRow>();
    subscriptions = result.results;
  } catch {
    return;
  }

  await Promise.allSettled(subscriptions.map(async ({ endpoint }) => {
    try {
      const token = await createVapidToken(endpoint, env);
      if (!token) return;
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          Authorization: `vapid t=${token}, k=${env.VAPID_PUBLIC_KEY!.trim()}`,
          TTL: "60",
          Urgency: type === "message" || type === "match" ? "high" : "normal",
        },
      });
      if (response.status === 404 || response.status === 410) {
        await env.DB.prepare("DELETE FROM push_subscriptions WHERE endpoint = ?").bind(endpoint).run();
      }
    } catch (error) {
      console.error("TUNU push delivery failed", error);
    }
  }));
}

function activityEmailCopy(type: TunuNotificationType, payload: Record<string, unknown>) {
  const conversationId = typeof payload.conversationId === "string" ? payload.conversationId : "";
  const conversationPath = conversationId
    ? `/app/messages?conversation=${encodeURIComponent(conversationId)}`
    : "/app/messages";
  if (type === "match") {
    return {
      subject: "You have a new TUNU match",
      preheader: "Mutual interest just became a match.",
      title: "You matched.",
      body: "Someone you liked likes you too. Open TUNU when you’re ready to say hello.",
      actionLabel: "Start the conversation",
      path: conversationPath,
    };
  }
  if (type === "message") {
    return {
      subject: "You have a new TUNU message",
      preheader: "A match sent you a new message.",
      title: "Someone said hello.",
      body: "You have a new message from one of your TUNU matches. Open the app when you’re ready to reply.",
      actionLabel: "Open messages",
      path: conversationPath,
    };
  }
  if (type === "introduction") {
    return {
      subject: "You have a new TUNU introduction",
      preheader: "Someone noticed you on TUNU.",
      title: "Someone noticed you.",
      body: "A TUNU member sent you an introduction before matching. Take a look when you’re ready.",
      actionLabel: "View activity",
      path: "/app/likes",
    };
  }
  return {
    subject: "Someone likes you on TUNU",
    preheader: "You have new activity on TUNU.",
    title: "Someone likes you.",
    body: "Someone liked your TUNU profile. Open TUNU to keep discovering and see what happens next.",
    actionLabel: "Open TUNU",
    path: "/app/likes",
  };
}

async function sendActivityEmail(
  env: CloudflareEnv,
  userId: string,
  type: TunuNotificationType,
  notificationId: string,
  createdAt: number,
  payload: Record<string, unknown>,
) {
  const apiKey = env.RESEND_API_KEY?.trim();
  const from = env.TUNU_EMAIL_FROM?.trim();
  if (!apiKey || !from) return;

  const settings = await getDeliverySettings(env, userId);
  if (settings?.email_activity !== 1) return;

  const throttleSeconds = type === "message" ? 15 * 60 : type === "like" || type === "introduction" ? 30 * 60 : 5 * 60;
  const recent = await env.DB.prepare(`
    SELECT 1 FROM notifications
    WHERE user_id = ? AND type = ? AND id <> ? AND created_at >= ?
    LIMIT 1
  `).bind(userId, type, notificationId, createdAt - throttleSeconds).first();
  if (recent) return;

  const account = await env.DB.prepare("SELECT email FROM users WHERE id = ? LIMIT 1")
    .bind(userId)
    .first<{ email: string }>();
  if (!account?.email) return;

  const copy = activityEmailCopy(type, payload);
  const appUrl = (env.APP_URL?.trim() || "https://jointunu.com").replace(/\/+$/, "");
  await sendTunuEmail({
    apiKey,
    from,
    to: account.email,
    subject: copy.subject,
    preheader: copy.preheader,
    title: copy.title,
    body: copy.body,
    actionLabel: copy.actionLabel,
    actionUrl: `${appUrl}${copy.path}`,
    categoryLabel: "TUNU ACTIVITY",
    footer: "You turned on email activity alerts. You can change this anytime in TUNU Settings.",
  });
}

// Likes and introductions can arrive in bursts: at most one phone push per type every 30 minutes.
// Matches and messages always push.
const NATIVE_PUSH_THROTTLE_SECONDS: Partial<Record<TunuNotificationType, number>> = { like: 30 * 60, introduction: 30 * 60 };

async function sendNativeActivityPush(
  env: CloudflareEnv,
  userId: string,
  type: TunuNotificationType,
  notificationId: string,
  createdAt: number,
  payload: Record<string, unknown>,
) {
  if (!(await pushAllowed(env, userId, type))) return;
  const throttleSeconds = NATIVE_PUSH_THROTTLE_SECONDS[type];
  if (throttleSeconds) {
    const recent = await env.DB.prepare(
      "SELECT 1 FROM notifications WHERE user_id = ? AND type = ? AND id <> ? AND created_at >= ? LIMIT 1",
    ).bind(userId, type, notificationId, createdAt - throttleSeconds).first();
    if (recent) return;
  }
  const conversationId = typeof payload.conversationId === "string" ? payload.conversationId : undefined;
  await sendNativePush(env, userId, type === "message" || type === "match" ? conversationId : undefined, type);
}

function queueNotificationDelivery(
  env: CloudflareEnv,
  userId: string,
  type: TunuNotificationType,
  notificationId: string,
  createdAt: number,
  payload: Record<string, unknown>,
) {
  const task = Promise.allSettled([
    sendNativeActivityPush(env, userId, type, notificationId, createdAt, payload),
    sendPushNotification(env, userId, type),
    sendActivityEmail(env, userId, type, notificationId, createdAt, payload),
  ]).then((results) => {
    for (const result of results) {
      if (result.status === "rejected") console.error("TUNU notification delivery failed", result.reason);
    }
  });

  void getCloudflareContext({ async: true }).then((runtime) => {
    const ctx = (runtime as unknown as { ctx?: { waitUntil?: (promise: Promise<unknown>) => void } }).ctx;
    if (ctx?.waitUntil) ctx.waitUntil(task);
    else void task;
  }).catch(() => { void task; });
}

export async function createNotification(env: CloudflareEnv, input: NotificationInput) {
  const id = crypto.randomUUID();
  const createdAt = input.createdAt ?? Math.floor(Date.now() / 1000);
  await env.DB.prepare(`
    INSERT INTO notifications (id, user_id, type, payload_json, created_at)
    VALUES (?, ?, ?, ?, ?)
  `).bind(id, input.userId, input.type, JSON.stringify(input.payload || {}), createdAt).run();
  queueNotificationDelivery(env, input.userId, input.type, id, createdAt, input.payload || {});
  return id;
}

/**
 * Best-effort notification: runs createNotification and swallows any error.
 * Use after a primary DB write has already committed so that a notification
 * failure does not surface a 500 or encourage the client to retry an
 * operation that has already succeeded.
 */
export async function tryCreateNotification(
  env: CloudflareEnv,
  input: NotificationInput,
): Promise<void> {
  try {
    await createNotification(env, input);
  } catch (error) {
    console.error("TUNU notification write failed (non-fatal)", error);
  }
}
