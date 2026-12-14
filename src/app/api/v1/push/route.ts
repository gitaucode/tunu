import { z } from 'zod';
import { apiV1Error, apiV1Success } from '@/lib/api-v1';
import { authenticateApiV1Request, rejectApiV1Mutation } from '@/lib/api-v1-request';

const body = z.object({ token: z.string().regex(/^(ExponentPushToken|ExpoPushToken)\[[A-Za-z0-9_-]+\]$/).max(250) }).strict();
async function update(request: Request, remove: boolean) {
  const forbidden = rejectApiV1Mutation(request);
  if (forbidden) return forbidden;
  const auth = await authenticateApiV1Request(request);
  if (!auth.ok) return auth.response;
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return apiV1Error('INVALID_PUSH_TOKEN', 'A valid notification token is required.', 400);
  const userId = auth.session.user.id;
  if (remove) await auth.env.DB.prepare('DELETE FROM native_push_tokens WHERE token=? AND user_id=? AND session_id=?').bind(parsed.data.token, userId, auth.session.session.id).run();
  else await auth.env.DB.batch([
    auth.env.DB.prepare(`INSERT INTO native_push_tokens(token,user_id,session_id,updated_at) VALUES(?,?,?,unixepoch())
      ON CONFLICT(token) DO UPDATE SET user_id=excluded.user_id,session_id=excluded.session_id,updated_at=excluded.updated_at`)
      .bind(parsed.data.token, userId, auth.session.session.id),
    auth.env.DB.prepare('DELETE FROM native_push_tokens WHERE user_id=? AND token NOT IN (SELECT token FROM native_push_tokens WHERE user_id=? ORDER BY updated_at DESC LIMIT 8)').bind(userId, userId),
  ]);
  return apiV1Success({ registered: !remove });
}
export const POST = (request: Request) => update(request, false);
export const DELETE = (request: Request) => update(request, true);
