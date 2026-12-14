import type { CloudflareEnv } from '@/lib/cloudflare';

export async function sendNativePush(env: CloudflareEnv, userId: string, conversationId?: string) {
  const rows = await env.DB.prepare(`SELECT p.token FROM native_push_tokens p
    JOIN session s ON s.id=p.session_id JOIN users u ON u.id=p.user_id
    WHERE p.user_id=? AND u.status NOT IN ('suspended','banned','deleted')
      AND s.userId=p.user_id AND (
        (typeof(s.expiresAt) IN ('integer','real') AND s.expiresAt > ?)
        OR (typeof(s.expiresAt)='text' AND julianday(s.expiresAt) > julianday('now'))
      )
    ORDER BY p.updated_at DESC LIMIT 8`).bind(userId, Date.now()).all<{ token: string }>();
  if (!rows.results.length) return;
  const response = await fetch('https://exp.host/--/api/v2/push/send', {
    method: 'POST', signal: AbortSignal.timeout(10000),
    headers: { 'Content-Type': 'application/json', ...(env.EXPO_ACCESS_TOKEN ? { Authorization: `Bearer ${env.EXPO_ACCESS_TOKEN}` } : {}) },
    // Lock-screen copy contains no member names, message text or private photos.
    body: JSON.stringify(rows.results.map(row => ({ to: row.token, title: 'TUNU', body: 'You have a new message.',
      sound: 'default', channelId: 'messages', data: { type: 'message', ...(conversationId ? { conversationId } : {}) }, ttl: 60 * 60 }))),
  });
  if (!response.ok) throw new Error('Native push delivery unavailable');
  const result = await response.json() as { data?: { status: string; details?: { error?: string } }[] };
  if (!Array.isArray(result.data) || result.data.length !== rows.results.length) throw new Error('Native push returned an invalid response');
  let failed = false;
  for (const [index, ticket] of (result.data || []).entries()) {
    if (ticket.details?.error === 'DeviceNotRegistered' && rows.results[index]) await env.DB.prepare('DELETE FROM native_push_tokens WHERE token=?').bind(rows.results[index].token).run();
    else if (ticket.status !== 'ok') failed = true;
  }
  if (failed) throw new Error('Native push could not deliver one or more notifications');
}
