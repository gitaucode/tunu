import type { CloudflareEnv } from "@/lib/cloudflare";
import { extendTunuPlus } from "@/lib/tunu-plus";

const PAYSTACK_API = "https://api.paystack.co";

type PaystackResponse<T> = {
  status: boolean;
  message: string;
  data: T;
};

export type PaystackTransaction = {
  id?: number | string;
  status?: string;
  reference?: string;
  amount?: number;
  currency?: string;
  channel?: string;
  paid_at?: string | null;
  paidAt?: string | null;
  created_at?: string | null;
  customer?: {
    email?: string | null;
    customer_code?: string | null;
  } | null;
  metadata?: Record<string, unknown> | string | null;
};

type InitializeTransactionInput = {
  email: string;
  amount: number;
  currency: string;
  reference: string;
  callbackUrl: string;
  channels: string[];
  plan?: string;
  metadata: Record<string, unknown>;
};

type InitializeTransactionData = {
  authorization_url: string;
  access_code: string;
  reference: string;
};

type SubscriptionManageData = {
  link: string;
};

type BillingTransactionRow = {
  user_id: string;
  reference: string;
  kind: "subscription_initial" | "subscription_renewal" | "prepaid";
  currency: string;
  amount: number;
  status: string;
  access_days: number | null;
};

type PaystackSubscriptionData = {
  status?: string;
  subscription_code?: string;
  email_token?: string;
  amount?: number;
  next_payment_date?: string | null;
  customer?: {
    email?: string | null;
    customer_code?: string | null;
  } | number | null;
  plan?: {
    plan_code?: string;
    currency?: string;
  } | number | null;
};

type PaystackRefundData = {
  status?: string;
  transaction_reference?: string;
  refund_reference?: string | null;
  amount?: number | string;
  currency?: string;
};

type PaystackInvoiceData = {
  invoice_code?: string;
  amount?: number;
  currency?: string;
  status?: string;
  paid?: boolean | number;
  paid_at?: string | null;
  period_end?: string | null;
  customer?: {
    email?: string | null;
    customer_code?: string | null;
  } | null;
  subscription?: {
    status?: string;
    subscription_code?: string;
    email_token?: string;
    amount?: number;
    next_payment_date?: string | null;
    plan?: {
      plan_code?: string;
    } | null;
  } | null;
  transaction?: {
    id?: number | string;
    reference?: string;
    status?: string;
    amount?: number;
    currency?: string;
    channel?: string;
  } | null;
};

export type PaystackWebhookEvent = {
  event: string;
  data: unknown;
};

function getSecret(env: CloudflareEnv) {
  const secret = env.PAYSTACK_SECRET_KEY?.trim();
  if (!secret) throw new Error("Paystack is not configured.");
  return secret;
}

async function paystackRequest<T>(
  env: CloudflareEnv,
  path: string,
  init: RequestInit = {},
): Promise<PaystackResponse<T>> {
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${getSecret(env)}`);
  headers.set("Content-Type", "application/json");

  const response = await fetch(`${PAYSTACK_API}${path}`, {
    ...init,
    headers,
  });

  const payload = await response.json().catch(() => null) as PaystackResponse<T> | null;
  if (!response.ok || !payload?.status) {
    throw new Error(payload?.message || "Paystack request failed.");
  }
  return payload;
}

export async function initializePaystackTransaction(
  env: CloudflareEnv,
  input: InitializeTransactionInput,
) {
  const body: Record<string, unknown> = {
    email: input.email,
    amount: String(input.amount),
    currency: input.currency,
    reference: input.reference,
    callback_url: input.callbackUrl,
    channels: input.channels,
    metadata: JSON.stringify(input.metadata),
  };
  if (input.plan) body.plan = input.plan;

  return paystackRequest<InitializeTransactionData>(env, "/transaction/initialize", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export async function verifyPaystackTransaction(env: CloudflareEnv, reference: string) {
  return paystackRequest<PaystackTransaction>(
    env,
    `/transaction/verify/${encodeURIComponent(reference)}`,
    { method: "GET" },
  );
}

export async function getPaystackSubscriptionManageLink(
  env: CloudflareEnv,
  subscriptionCode: string,
) {
  return paystackRequest<SubscriptionManageData>(
    env,
    `/subscription/${encodeURIComponent(subscriptionCode)}/manage/link`,
    { method: "GET" },
  );
}

export async function disablePaystackSubscription(
  env: CloudflareEnv,
  subscriptionCode: string,
  emailToken: string,
) {
  return paystackRequest<Record<string, never>>(env, "/subscription/disable", {
    method: "POST",
    body: JSON.stringify({
      code: subscriptionCode,
      token: emailToken,
    }),
  });
}

export async function fetchPaystackSubscription(
  env: CloudflareEnv,
  subscriptionCode: string,
) {
  return paystackRequest<PaystackSubscriptionData>(
    env,
    `/subscription/${encodeURIComponent(subscriptionCode)}`,
    { method: "GET" },
  );
}

function toUnix(value: string | null | undefined) {
  if (!value) return null;
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? Math.floor(timestamp / 1000) : null;
}

async function setPaidEntitlementAtLeast(
  env: CloudflareEnv,
  userId: string,
  plusUntil: number,
) {
  const current = await env.DB.prepare(
    "SELECT plus_until FROM tunu_plus_entitlements WHERE user_id = ? LIMIT 1",
  ).bind(userId).first<{ plus_until: number }>();

  if (Number(current?.plus_until || 0) >= plusUntil) return Number(current?.plus_until || 0);

  const now = Math.floor(Date.now() / 1000);
  await env.DB.prepare(`
    INSERT INTO tunu_plus_entitlements (user_id, plus_until, last_source, updated_at)
    VALUES (?, ?, 'paid', ?)
    ON CONFLICT(user_id) DO UPDATE SET
      plus_until = excluded.plus_until,
      last_source = 'paid',
      updated_at = excluded.updated_at
  `).bind(userId, plusUntil, now).run();

  return plusUntil;
}

function transactionPaidAt(transaction: PaystackTransaction) {
  return toUnix(transaction.paid_at || transaction.paidAt || transaction.created_at)
    || Math.floor(Date.now() / 1000);
}

export async function applySuccessfulPaystackCharge(
  env: CloudflareEnv,
  transaction: PaystackTransaction,
) {
  const reference = String(transaction.reference || "").trim();
  if (!reference || transaction.status !== "success") {
    return { handled: false, reason: "not_success" as const };
  }

  const local = await env.DB.prepare(`
    SELECT user_id, reference, kind, currency, amount, status, access_days
    FROM billing_transactions
    WHERE reference = ?
    LIMIT 1
  `).bind(reference).first<BillingTransactionRow>();

  if (!local) return { handled: false, reason: "unknown_reference" as const };

  const amount = Number(transaction.amount || 0);
  const currency = String(transaction.currency || "").toUpperCase();
  if (amount !== Number(local.amount) || currency !== local.currency.toUpperCase()) {
    return { handled: false, reason: "amount_mismatch" as const };
  }

  if (local.status === "success") {
    return { handled: true, alreadyProcessed: true, userId: local.user_id };
  }

  const now = Math.floor(Date.now() / 1000);
  const paidAt = transactionPaidAt(transaction);
  const claimed = await env.DB.prepare(`
    UPDATE billing_transactions
    SET
      provider_transaction_id = ?,
      channel = ?,
      status = 'success',
      paid_at = ?,
      updated_at = ?
    WHERE reference = ? AND status <> 'success'
  `).bind(
    transaction.id != null ? String(transaction.id) : null,
    transaction.channel || null,
    paidAt,
    now,
    reference,
  ).run();

  if (Number(claimed.meta.changes || 0) === 0) {
    return { handled: true, alreadyProcessed: true, userId: local.user_id };
  }

  if (local.kind === "prepaid") {
    await extendTunuPlus(env, local.user_id, Math.max(1, Number(local.access_days || 30)), "paid");
  } else if (local.kind === "subscription_initial") {
    const initialDays = Math.max(1, Number(local.access_days || 30));
    await setPaidEntitlementAtLeast(env, local.user_id, paidAt + initialDays * 24 * 60 * 60);
  }

  return { handled: true, alreadyProcessed: false, userId: local.user_id };
}

async function findUserByEmail(db: D1Database, email: string | null | undefined) {
  const normalized = String(email || "").trim().toLowerCase();
  if (!normalized) return null;
  return db.prepare(
    "SELECT id FROM users WHERE lower(email) = lower(?) AND status <> 'deleted' LIMIT 1",
  ).bind(normalized).first<{ id: string }>();
}

async function subscriptionUser(
  env: CloudflareEnv,
  subscriptionCode: string | null | undefined,
  email: string | null | undefined,
) {
  const code = String(subscriptionCode || "").trim();
  if (code) {
    const existing = await env.DB.prepare(
      "SELECT user_id FROM billing_subscriptions WHERE subscription_code = ? LIMIT 1",
    ).bind(code).first<{ user_id: string }>();
    if (existing) return existing.user_id;
  }

  const user = await findUserByEmail(env.DB, email);
  if (!user) return null;

  const localPurchase = await env.DB.prepare(`
    SELECT 1 AS ok
    FROM billing_transactions
    WHERE user_id = ? AND kind = 'subscription_initial' AND status IN ('pending','success')
    ORDER BY created_at DESC
    LIMIT 1
  `).bind(user.id).first<{ ok: number }>();

  return localPurchase ? user.id : null;
}

function normalizeSubscriptionStatus(value: string | null | undefined) {
  const status = String(value || "").trim().toLowerCase();
  if (status === "active") return "active";
  if (status === "non-renewing" || status === "non_renewing") return "non_renewing";
  if (status === "attention") return "attention";
  if (status === "cancelled" || status === "canceled") return "cancelled";
  if (status === "complete" || status === "completed") return "completed";
  return "pending";
}

async function upsertSubscription(
  env: CloudflareEnv,
  userId: string,
  data: PaystackSubscriptionData,
  fallbackCurrency = "KES",
) {
  const now = Math.floor(Date.now() / 1000);
  const planCode = typeof data.plan === "object" && data.plan ? data.plan.plan_code || null : null;
  const currency = typeof data.plan === "object" && data.plan ? data.plan.currency || fallbackCurrency : fallbackCurrency;
  const customerCode = typeof data.customer === "object" && data.customer ? data.customer.customer_code || null : null;
  const nextPaymentAt = toUnix(data.next_payment_date);
  const status = normalizeSubscriptionStatus(data.status);

  await env.DB.prepare(`
    INSERT INTO billing_subscriptions (
      user_id, provider, customer_code, subscription_code, email_token,
      plan_code, currency, amount, status, next_payment_at, current_period_end,
      created_at, updated_at
    )
    VALUES (?, 'paystack', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET
      customer_code = COALESCE(excluded.customer_code, billing_subscriptions.customer_code),
      subscription_code = COALESCE(excluded.subscription_code, billing_subscriptions.subscription_code),
      email_token = COALESCE(excluded.email_token, billing_subscriptions.email_token),
      plan_code = COALESCE(excluded.plan_code, billing_subscriptions.plan_code),
      currency = COALESCE(excluded.currency, billing_subscriptions.currency),
      amount = COALESCE(excluded.amount, billing_subscriptions.amount),
      status = excluded.status,
      next_payment_at = COALESCE(excluded.next_payment_at, billing_subscriptions.next_payment_at),
      current_period_end = COALESCE(excluded.current_period_end, billing_subscriptions.current_period_end),
      updated_at = excluded.updated_at
  `).bind(
    userId,
    customerCode,
    data.subscription_code || null,
    data.email_token || null,
    planCode,
    currency || fallbackCurrency,
    data.amount != null ? Number(data.amount) : null,
    status,
    nextPaymentAt,
    nextPaymentAt,
    now,
    now,
  ).run();

  if ((status === "active" || status === "non_renewing" || status === "attention") && nextPaymentAt) {
    await setPaidEntitlementAtLeast(env, userId, nextPaymentAt);
  }

  return { status, nextPaymentAt };
}

async function eventAlreadyProcessed(env: CloudflareEnv, eventKey: string) {
  const row = await env.DB.prepare(
    "SELECT event_key FROM billing_webhook_events WHERE event_key = ? LIMIT 1",
  ).bind(eventKey).first<{ event_key: string }>();
  return Boolean(row);
}

async function rememberEvent(
  env: CloudflareEnv,
  eventKey: string,
  eventType: string,
  providerReference: string | null,
) {
  await env.DB.prepare(`
    INSERT OR IGNORE INTO billing_webhook_events
      (event_key, event_type, provider_reference, processed_at)
    VALUES (?, ?, ?, ?)
  `).bind(
    eventKey,
    eventType,
    providerReference,
    Math.floor(Date.now() / 1000),
  ).run();
}

export async function processPaystackWebhook(
  env: CloudflareEnv,
  webhook: PaystackWebhookEvent,
) {
  const event = String(webhook.event || "");
  const data = webhook.data as Record<string, unknown> | null;
  if (!event || !data) return { handled: false };

  if (event === "charge.success") {
    const transaction = data as unknown as PaystackTransaction;
    const reference = String(transaction.reference || "");
    const eventKey = `charge.success:${transaction.id ?? reference}`;
    if (await eventAlreadyProcessed(env, eventKey)) return { handled: true, duplicate: true };

    const result = await applySuccessfulPaystackCharge(env, transaction);
    if (result.handled) await rememberEvent(env, eventKey, event, reference || null);
    return result;
  }

  if (event === "subscription.create") {
    const subscription = data as unknown as PaystackSubscriptionData;
    const code = String(subscription.subscription_code || "");
    const eventKey = `subscription.create:${code}`;
    if (!code || await eventAlreadyProcessed(env, eventKey)) return { handled: Boolean(code), duplicate: true };

    let resolved = subscription;
    let customerEmail = typeof resolved.customer === "object" && resolved.customer
      ? resolved.customer.email
      : null;

    if (!customerEmail || typeof resolved.plan !== "object") {
      try {
        const fetched = await fetchPaystackSubscription(env, code);
        resolved = fetched.data;
        customerEmail = typeof resolved.customer === "object" && resolved.customer
          ? resolved.customer.email
          : customerEmail;
      } catch (error) {
        console.error("TUNU could not fetch Paystack subscription details", error);
      }
    }

    const configuredPlans = [
      env.PAYSTACK_PLAN_KES_WEEKLY?.trim(),
      env.PAYSTACK_PLAN_KES_MONTHLY?.trim(),
      env.PAYSTACK_PLAN_KES_ANNUAL?.trim(),
    ].filter((value): value is string => Boolean(value));
    const resolvedPlan = typeof resolved.plan === "object" && resolved.plan
      ? resolved.plan.plan_code?.trim()
      : null;
    if (configuredPlans.length && resolvedPlan && !configuredPlans.includes(resolvedPlan)) {
      return { handled: false };
    }

    const userId = await subscriptionUser(env, code, customerEmail);
    if (!userId) return { handled: false };

    await upsertSubscription(env, userId, resolved);
    await rememberEvent(env, eventKey, event, code);
    return { handled: true };
  }

  if (event === "subscription.not_renew" || event === "subscription.disable") {
    const subscription = data as unknown as PaystackSubscriptionData;
    const code = String(subscription.subscription_code || "");
    const status = event === "subscription.not_renew"
      ? "non_renewing"
      : normalizeSubscriptionStatus(subscription.status || "cancelled");
    const eventKey = `${event}:${code}:${status}`;
    if (!code || await eventAlreadyProcessed(env, eventKey)) return { handled: Boolean(code), duplicate: true };

    await env.DB.prepare(`
      UPDATE billing_subscriptions
      SET status = ?, next_payment_at = COALESCE(?, next_payment_at), updated_at = ?
      WHERE subscription_code = ?
    `).bind(
      status,
      toUnix(subscription.next_payment_date),
      Math.floor(Date.now() / 1000),
      code,
    ).run();

    await rememberEvent(env, eventKey, event, code);
    return { handled: true };
  }

  if (event === "refund.processed") {
    const refund = data as unknown as PaystackRefundData;
    const reference = String(refund.transaction_reference || "").trim();
    const refundReference = String(refund.refund_reference || "").trim();
    const eventKey = `refund.processed:${refundReference || reference}`;
    if (!reference || await eventAlreadyProcessed(env, eventKey)) {
      return { handled: Boolean(reference), duplicate: true };
    }

    const local = await env.DB.prepare(
      "SELECT id FROM billing_transactions WHERE reference = ? LIMIT 1",
    ).bind(reference).first<{ id: string }>();
    if (!local) return { handled: false };

    await env.DB.prepare(
      "UPDATE billing_transactions SET status = 'refunded', updated_at = ? WHERE reference = ?",
    ).bind(Math.floor(Date.now() / 1000), reference).run();

    await rememberEvent(env, eventKey, event, refundReference || reference);
    return { handled: true };
  }

  if (event === "invoice.update" || event === "invoice.payment_failed") {
    const invoice = data as unknown as PaystackInvoiceData;
    const code = String(invoice.subscription?.subscription_code || "");
    const invoiceCode = String(invoice.invoice_code || "");
    const eventKey = `${event}:${invoiceCode || code}:${invoice.status || ""}`;
    if ((!invoiceCode && !code) || await eventAlreadyProcessed(env, eventKey)) {
      return { handled: Boolean(invoiceCode || code), duplicate: true };
    }

    const row = code
      ? await env.DB.prepare(
          "SELECT user_id FROM billing_subscriptions WHERE subscription_code = ? LIMIT 1",
        ).bind(code).first<{ user_id: string }>()
      : null;
    const userId = row?.user_id || await subscriptionUser(env, code, invoice.customer?.email);
    if (!userId) return { handled: false };

    const now = Math.floor(Date.now() / 1000);
    if (event === "invoice.payment_failed") {
      if (code) {
        await env.DB.prepare(
          "UPDATE billing_subscriptions SET status = 'attention', updated_at = ? WHERE subscription_code = ?",
        ).bind(now, code).run();
      }
      await rememberEvent(env, eventKey, event, invoiceCode || code);
      return { handled: true };
    }

    const paid = invoice.paid === true || invoice.paid === 1 || invoice.status === "success";
    if (!paid) {
      await rememberEvent(env, eventKey, event, invoiceCode || code);
      return { handled: true };
    }

    const reference = String(invoice.transaction?.reference || "").trim();
    const amount = Number(invoice.transaction?.amount ?? invoice.amount ?? invoice.subscription?.amount ?? 0);
    const currency = String(invoice.transaction?.currency || invoice.currency || "KES").toUpperCase();
    const paidAt = toUnix(invoice.paid_at) || now;
    const nextPaymentAt = toUnix(invoice.subscription?.next_payment_date);
    const periodEnd = toUnix(invoice.period_end);
    const accessUntil = nextPaymentAt || periodEnd || paidAt + 32 * 24 * 60 * 60;

    if (reference && amount > 0) {
      const existing = await env.DB.prepare(
        "SELECT id FROM billing_transactions WHERE reference = ? LIMIT 1",
      ).bind(reference).first<{ id: string }>();

      if (existing) {
        await env.DB.prepare(`
          UPDATE billing_transactions
          SET provider_transaction_id = COALESCE(?, provider_transaction_id),
              channel = COALESCE(?, channel),
              status = 'success',
              paid_at = COALESCE(paid_at, ?),
              updated_at = ?
          WHERE reference = ?
        `).bind(
          invoice.transaction?.id != null ? String(invoice.transaction.id) : null,
          invoice.transaction?.channel || null,
          paidAt,
          now,
          reference,
        ).run();
      } else {
        await env.DB.prepare(`
          INSERT INTO billing_transactions (
            id, user_id, provider, reference, provider_transaction_id,
            kind, channel, currency, amount, status, access_days,
            paid_at, metadata_json, created_at, updated_at
          )
          VALUES (?, ?, 'paystack', ?, ?, 'subscription_renewal', ?, ?, ?, 'success', NULL, ?, ?, ?, ?)
        `).bind(
          crypto.randomUUID(),
          userId,
          reference,
          invoice.transaction?.id != null ? String(invoice.transaction.id) : null,
          invoice.transaction?.channel || null,
          currency,
          amount,
          paidAt,
          JSON.stringify({ invoiceCode, subscriptionCode: code }),
          now,
          now,
        ).run();
      }
    }

    if (code) {
      await env.DB.prepare(`
        UPDATE billing_subscriptions
        SET status = 'active',
            next_payment_at = COALESCE(?, next_payment_at),
            current_period_end = COALESCE(?, current_period_end),
            updated_at = ?
        WHERE subscription_code = ?
      `).bind(nextPaymentAt, accessUntil, now, code).run();
    }

    await setPaidEntitlementAtLeast(env, userId, accessUntil);
    await rememberEvent(env, eventKey, event, invoiceCode || code);
    return { handled: true };
  }

  return { handled: false };
}

export async function verifyPaystackSignature(
  secret: string,
  rawBody: string,
  signature: string | null,
) {
  if (!signature) return false;

  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-512" },
    false,
    ["sign"],
  );
  const digest = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(rawBody),
  );
  const expected = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  const received = signature.trim().toLowerCase();

  if (expected.length !== received.length) return false;
  let mismatch = 0;
  for (let index = 0; index < expected.length; index += 1) {
    mismatch |= expected.charCodeAt(index) ^ received.charCodeAt(index);
  }
  return mismatch === 0;
}
