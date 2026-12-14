import { importPKCS8, SignJWT } from 'jose';
import type { CloudflareEnv } from '@/lib/cloudflare';

export const PLAY_PACKAGE = 'com.jointunu.app';
export const PLAY_PRODUCT = 'tunu_plus';
export const PLAY_BASE_PLAN = 'monthly';
const API = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${PLAY_PACKAGE}/purchases`;
export class PlayBillingError extends Error {
  constructor(public code: string, message: string, public status = 503) { super(message); }
}
export function playBillingEnabled(env: CloudflareEnv) {
  return env.GOOGLE_PLAY_BILLING_ENABLED === 'true' && Boolean(env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON);
}
export async function playAccountId(userId: string) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`tunu:play:${userId}`));
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
}

// Cache per credential, never log credentials, OAuth responses or purchase tokens.
let cached: { credential: string; token: string; until: number } | undefined;
async function accessToken(env: CloudflareEnv) {
  const credential = env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON;
  if (!credential) throw new PlayBillingError('BILLING_UNAVAILABLE', 'Google Play billing is temporarily unavailable.');
  if (cached?.credential === credential && cached.until > Date.now()) return cached.token;
  try {
    const account = JSON.parse(credential) as { client_email: string; private_key: string };
    const key = await importPKCS8(account.private_key, 'RS256');
    const assertion = await new SignJWT({ scope: 'https://www.googleapis.com/auth/androidpublisher' })
      .setProtectedHeader({ alg: 'RS256' }).setIssuer(account.client_email)
      .setAudience('https://oauth2.googleapis.com/token').setIssuedAt().setExpirationTime('1h').sign(key);
    const response = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST', signal: AbortSignal.timeout(12000),
      body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }),
    });
    const data = await response.json() as { access_token?: string; expires_in?: number };
    if (!response.ok || !data.access_token) throw new Error('OAuth failed');
    cached = { credential, token: data.access_token, until: Date.now() + Math.min(data.expires_in || 3600, 3600) * 1000 - 60000 };
    return cached.token;
  } catch { throw new PlayBillingError('BILLING_UNAVAILABLE', 'Google Play billing could not be reached. Please try again.'); }
}
async function playRequest(env: CloudflareEnv, path: string, body?: object) {
  const token = await accessToken(env);
  let response: Response;
  try {
    response = await fetch(API + path, {
      method: body ? 'POST' : 'GET', signal: AbortSignal.timeout(12000),
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch { throw new PlayBillingError('BILLING_UNAVAILABLE', 'Google Play billing could not be reached. Please try again.'); }
  if (!response.ok) {
    if (response.status === 404 || response.status === 410) throw new PlayBillingError('PURCHASE_NOT_FOUND', 'Google Play could not confirm this purchase.', 400);
    throw new PlayBillingError('BILLING_UNAVAILABLE', 'Google Play could not verify this purchase. Please try again.');
  }
  return response;
}
export type PlaySubscription = {
  subscriptionState?: string;
  acknowledgementState?: string;
  linkedPurchaseToken?: string;
  externalAccountIdentifiers?: { obfuscatedExternalAccountId?: string };
  lineItems?: { productId?: string; expiryTime?: string; offerDetails?: { basePlanId?: string }; autoRenewingPlan?: { autoRenewEnabled?: boolean } }[];
};
export type StoredPlaySubscription = { user_id: string | null; account_id: string; purchase_token: string };

export async function syncPlayNotification(env: CloudflareEnv, purchaseToken: string) {
  const stored = await env.DB.prepare('SELECT user_id FROM google_play_subscriptions WHERE purchase_token = ?').bind(purchaseToken).first<StoredPlaySubscription>();
  if (stored) {
    if (stored.user_id) await syncPlayPurchase(env, stored.user_id, purchaseToken);
    return;
  }
  // Handles deferred payments completed with the app closed, before its first verification.
  const remote = await (await playRequest(env, `/subscriptionsv2/tokens/${encodeURIComponent(purchaseToken)}`)).json() as PlaySubscription;
  const accountId = remote.externalAccountIdentifiers?.obfuscatedExternalAccountId;
  if (!accountId) return;
  const account = await env.DB.prepare('SELECT user_id FROM google_play_accounts WHERE account_id=?').bind(accountId).first<{ user_id: string | null }>();
  if (account?.user_id) await syncPlayPurchase(env, account.user_id, purchaseToken);
}

export async function syncPlayPurchase(env: CloudflareEnv, userId: string, purchaseToken: string) {
  const remote = await (await playRequest(env, `/subscriptionsv2/tokens/${encodeURIComponent(purchaseToken)}`)).json() as PlaySubscription;
  const accountId = await playAccountId(userId);
  if (remote.externalAccountIdentifiers?.obfuscatedExternalAccountId !== accountId) {
    throw new PlayBillingError('PURCHASE_ACCOUNT_MISMATCH', 'This Google Play purchase belongs to a different TUNU account.', 409);
  }
  const line = remote.lineItems?.find(item => item.productId === PLAY_PRODUCT && item.offerDetails?.basePlanId === PLAY_BASE_PLAN);
  if (!line) throw new PlayBillingError('PURCHASE_INVALID', 'This purchase is not a TUNU+ monthly subscription.', 400);
  const existing = await env.DB.prepare('SELECT user_id, account_id FROM google_play_subscriptions WHERE purchase_token = ?')
    .bind(purchaseToken).first<StoredPlaySubscription>();
  if (existing && existing.user_id !== userId) throw new PlayBillingError('PURCHASE_ACCOUNT_MISMATCH', 'This purchase cannot be moved to this TUNU account.', 409);
  if (remote.linkedPurchaseToken) {
    const linked = await env.DB.prepare('SELECT user_id FROM google_play_subscriptions WHERE purchase_token = ?')
      .bind(remote.linkedPurchaseToken).first<StoredPlaySubscription>();
    if (linked && linked.user_id !== userId) throw new PlayBillingError('PURCHASE_ACCOUNT_MISMATCH', 'This purchase cannot be moved to this TUNU account.', 409);
  }
  const state = remote.subscriptionState || 'SUBSCRIPTION_STATE_UNSPECIFIED';
  const parsedExpiry = Date.parse(line.expiryTime || '');
  const expires = Number.isFinite(parsedExpiry) ? Math.floor(parsedExpiry / 1000) : 0;
  const active = ['SUBSCRIPTION_STATE_ACTIVE', 'SUBSCRIPTION_STATE_IN_GRACE_PERIOD', 'SUBSCRIPTION_STATE_CANCELED'].includes(state) && expires > Date.now() / 1000;
  // Acknowledge verified, completed purchases only. Pending purchases grant nothing.
  if (active && remote.acknowledgementState === 'ACKNOWLEDGEMENT_STATE_PENDING') {
    await playRequest(env, `/subscriptions/${PLAY_PRODUCT}/tokens/${encodeURIComponent(purchaseToken)}:acknowledge`, {});
  }
  await env.DB.prepare(`INSERT INTO google_play_subscriptions
    (purchase_token, user_id, account_id, product_id, base_plan_id, state, expires_at, auto_renew, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, unixepoch())
    ON CONFLICT(purchase_token) DO UPDATE SET state=excluded.state, expires_at=excluded.expires_at,
      auto_renew=excluded.auto_renew, updated_at=excluded.updated_at
    WHERE google_play_subscriptions.user_id = excluded.user_id`)
    .bind(purchaseToken, userId, accountId, PLAY_PRODUCT, PLAY_BASE_PLAN, state, active ? expires : 0, line.autoRenewingPlan?.autoRenewEnabled ? 1 : 0).run();
  // A replacement invalidates the old token; never stack paid time on retries.
  if (remote.linkedPurchaseToken) await env.DB.prepare('UPDATE google_play_subscriptions SET expires_at=0, auto_renew=0 WHERE purchase_token=? AND user_id=?').bind(remote.linkedPurchaseToken, userId).run();
  return { active, expiresAt: active ? expires : null, state };
}

export async function cancelPlaySubscriptions(env: CloudflareEnv, userId: string) {
  const rows = await env.DB.prepare('SELECT purchase_token FROM google_play_subscriptions WHERE user_id = ? AND auto_renew = 1').bind(userId).all<{ purchase_token: string }>();
  for (const row of rows.results) {
    // Reconcile expired/cancelled plans so stale local renewal flags cannot block deletion.
    let current: Awaited<ReturnType<typeof syncPlayPurchase>>;
    try { current = await syncPlayPurchase(env, userId, row.purchase_token); }
    catch (error) {
      if (!(error instanceof PlayBillingError) || error.code !== 'PURCHASE_NOT_FOUND') throw error;
      // Google retires long-expired tokens; there is no remaining plan to cancel.
      await env.DB.prepare('UPDATE google_play_subscriptions SET expires_at=0, auto_renew=0 WHERE purchase_token=? AND user_id=?').bind(row.purchase_token, userId).run();
      continue;
    }
    if (current.state === 'SUBSCRIPTION_STATE_EXPIRED' || current.state === 'SUBSCRIPTION_STATE_CANCELED') continue;
    await playRequest(env, `/subscriptionsv2/tokens/${encodeURIComponent(row.purchase_token)}:cancel`, {
      cancellationContext: { cancellationType: 'DEVELOPER_REQUESTED_STOP_PAYMENTS' },
    });
    await env.DB.prepare('UPDATE google_play_subscriptions SET auto_renew=0 WHERE purchase_token=?').bind(row.purchase_token).run();
  }
}
