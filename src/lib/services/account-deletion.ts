import type { CloudflareEnv } from '@/lib/cloudflare';
import { disablePaystackSubscription, fetchPaystackSubscription } from '@/lib/paystack';
import { cancelPlaySubscriptions } from '@/lib/google-play';

export class AccountDeletionError extends Error {
  constructor(public code: string, message: string, public status: number) { super(message); }
}

export async function deleteOwnAccount(env: CloudflareEnv, userId: string) {
  const account = await env.DB.prepare('SELECT email FROM "user" WHERE id = ?').bind(userId).first<{ email: string }>();
  if (!account) throw new AccountDeletionError('UNAUTHORIZED', 'Please log in again.', 401);
  try { await cancelPlaySubscriptions(env, userId); }
  catch { throw new AccountDeletionError('BILLING_UNAVAILABLE', 'We couldn’t cancel your Google Play subscription. Please try again.', 502); }
  const subscription = await env.DB.prepare('SELECT provider, subscription_code, email_token, status FROM billing_subscriptions WHERE user_id = ?')
    .bind(userId).first<{ provider: string; subscription_code: string | null; email_token: string | null; status: string }>();
  if (subscription && !['cancelled', 'completed', 'non_renewing'].includes(subscription.status)) {
    if (!subscription.subscription_code && subscription.status !== 'pending') {
      throw new AccountDeletionError('BILLING_ACTION_REQUIRED', 'Open Billing to check your subscription, then try again.', 409);
    }
    if (subscription.subscription_code) {
      if (subscription.provider !== 'paystack') throw new AccountDeletionError('BILLING_ACTION_REQUIRED', 'Cancel your recurring plan in Billing, then try again.', 409);
      try {
        const remote = await fetchPaystackSubscription(env, subscription.subscription_code);
        if (!['cancelled', 'canceled', 'complete', 'completed', 'non-renewing', 'non_renewing'].includes(remote.data.status || '')) {
          const token = remote.data.email_token || subscription.email_token;
          if (!token) throw new Error('Cancellation unavailable');
          await disablePaystackSubscription(env, subscription.subscription_code, token);
        }
        await env.DB.prepare("UPDATE billing_subscriptions SET status='cancelled', next_payment_at=NULL, updated_at=unixepoch() WHERE user_id=?").bind(userId).run();
      } catch {
        throw new AccountDeletionError('BILLING_UNAVAILABLE', 'We couldn’t cancel your recurring plan. Please try again.', 502);
      }
    }
  }
  const photos = await env.DB.prepare('SELECT r2_key, blurred_r2_key, thumbnail_r2_key FROM profile_photos WHERE user_id = ?')
    .bind(userId).all<{ r2_key: string; blurred_r2_key: string | null; thumbnail_r2_key: string | null }>();
  const keys = [...new Set(photos.results.flatMap(photo => [photo.r2_key, photo.blurred_r2_key, photo.thumbnail_r2_key].filter((key): key is string => Boolean(key))))];
  // Keep the account and its photo-key records available for retry if storage
  // cleanup fails. R2 deletion is idempotent, including already removed keys.
  const cleanup = await Promise.allSettled(keys.map(key => env.PROFILE_PHOTOS.delete(key)));
  if (cleanup.some(result => result.status === 'rejected')) throw new AccountDeletionError('PHOTO_CLEANUP_FAILED', 'Couldn’t remove all your photos. Please try again.', 503);
  try {
    await env.DB.batch([
      env.DB.prepare('DELETE FROM verification WHERE identifier = ? OR value = ?').bind(account.email, userId),
      env.DB.prepare('DELETE FROM users WHERE id = ?').bind(userId),
      env.DB.prepare('DELETE FROM "user" WHERE id = ?').bind(userId),
    ]);
  } catch {
    throw new AccountDeletionError('DELETE_FAILED', 'Couldn’t finish deleting your account. Please try again.', 503);
  }
}
