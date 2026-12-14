import { z } from 'zod';
import { getAuth } from '@/lib/auth';
import { getCloudflareEnv } from '@/lib/cloudflare';
import { apiV1Error, apiV1Success } from '@/lib/api-v1';
import { rejectApiV1Mutation } from '@/lib/api-v1-request';
import { AccountDeletionError, deleteOwnAccount } from '@/lib/services/account-deletion';

const confirmation = z.object({ confirmation: z.literal('DELETE') }).strict();

export async function DELETE(request: Request) {
  const forbidden = rejectApiV1Mutation(request);
  if (forbidden) return forbidden;
  const auth = await getAuth();
  // Destructive actions must validate the database session, not a cached cookie.
  const session = await auth.api.getSession({ headers: request.headers, query: { disableCookieCache: true } });
  if (!session) return apiV1Error('UNAUTHORIZED', 'Please log in again.', 401);
  const parsed = confirmation.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return apiV1Error('CONFIRMATION_REQUIRED', 'Type DELETE to confirm.', 400);
  try {
    await deleteOwnAccount(await getCloudflareEnv(), session.user.id);
    return apiV1Success({ deleted: true, userId: session.user.id });
  } catch (error) {
    if (error instanceof AccountDeletionError) return apiV1Error(error.code, error.message, error.status);
    return apiV1Error('DELETE_FAILED', 'Couldn’t finish deleting your account. Please try again.', 503);
  }
}
