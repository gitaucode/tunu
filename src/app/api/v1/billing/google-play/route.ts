import { z } from 'zod';
import { apiV1Error, apiV1Success } from '@/lib/api-v1';
import { authenticateApiV1Request, rejectApiV1Mutation } from '@/lib/api-v1-request';
import { playAccountId, playBillingEnabled, PLAY_BASE_PLAN, PLAY_PRODUCT, PlayBillingError, syncPlayPurchase } from '@/lib/google-play';

export async function GET(request: Request) {
  const auth = await authenticateApiV1Request(request);
  if (!auth.ok) return auth.response;
  const accountId = await playAccountId(auth.session.user.id);
  await auth.env.DB.prepare('INSERT INTO google_play_accounts(account_id,user_id) VALUES(?,?) ON CONFLICT(account_id) DO NOTHING').bind(accountId, auth.session.user.id).run();
  return apiV1Success({ enabled: playBillingEnabled(auth.env), verificationAvailable: Boolean(auth.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON), productId: PLAY_PRODUCT, basePlanId: PLAY_BASE_PLAN, accountId });
}
const purchase = z.object({ purchaseToken: z.string().min(10).max(4096) }).strict();
export async function POST(request: Request) {
  const forbidden = rejectApiV1Mutation(request);
  if (forbidden) return forbidden;
  const auth = await authenticateApiV1Request(request);
  if (!auth.ok) return auth.response;
  const parsed = purchase.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return apiV1Error('INVALID_PURCHASE', 'A valid Google Play purchase is required.', 400);
  try { return apiV1Success(await syncPlayPurchase(auth.env, auth.session.user.id, parsed.data.purchaseToken)); }
  catch (error) {
    if (error instanceof PlayBillingError) return apiV1Error(error.code, error.message, error.status);
    return apiV1Error('BILLING_UNAVAILABLE', 'Your purchase could not be confirmed. Please try Restore purchases.', 503);
  }
}
