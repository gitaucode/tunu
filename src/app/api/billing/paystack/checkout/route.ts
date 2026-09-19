import { NextResponse } from "next/server";
import { getAuth } from "@/lib/auth";
import { getAppSettings } from "@/lib/app-settings";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { initializePaystackTransaction } from "@/lib/paystack";
import { rejectCrossSiteMutation, rejectRestrictedAccount } from "@/lib/request-security";

type CheckoutMode =
  | "card_weekly"
  | "card_monthly"
  | "card_annual"
  | "mpesa_7d"
  | "mpesa_30d"
  | "mpesa_365d";

type CheckoutOption = {
  kind: "subscription_initial" | "prepaid";
  amountKes: number;
  accessDays: number | null;
  channels: string[];
  label: string;
};

const OPTIONS: Record<CheckoutMode, CheckoutOption> = {
  card_weekly: {
    kind: "subscription_initial",
    amountKes: 450,
    accessDays: 7,
    channels: ["card"],
    label: "TUNU+ Weekly",
  },
  card_monthly: {
    kind: "subscription_initial",
    amountKes: 1500,
    accessDays: 30,
    channels: ["card"],
    label: "TUNU+ Monthly",
  },
  card_annual: {
    kind: "subscription_initial",
    amountKes: 14000,
    accessDays: 365,
    channels: ["card"],
    label: "TUNU+ Annual",
  },
  mpesa_7d: {
    kind: "prepaid",
    amountKes: 450,
    accessDays: 7,
    channels: ["mobile_money"],
    label: "TUNU+ 7 days",
  },
  mpesa_30d: {
    kind: "prepaid",
    amountKes: 1500,
    accessDays: 30,
    channels: ["mobile_money"],
    label: "TUNU+ 30 days",
  },
  mpesa_365d: {
    kind: "prepaid",
    amountKes: 14000,
    accessDays: 365,
    channels: ["mobile_money"],
    label: "TUNU+ 365 days",
  },
};

function isCheckoutMode(value: string): value is CheckoutMode {
  return value in OPTIONS;
}

function planForMode(env: Awaited<ReturnType<typeof getCloudflareEnv>>, mode: CheckoutMode) {
  if (mode === "card_weekly") return env.PAYSTACK_PLAN_KES_WEEKLY?.trim();
  if (mode === "card_monthly") return env.PAYSTACK_PLAN_KES_MONTHLY?.trim();
  if (mode === "card_annual") return env.PAYSTACK_PLAN_KES_ANNUAL?.trim();
  return undefined;
}

function makeReference(mode: CheckoutMode) {
  const suffix = crypto.randomUUID().replaceAll("-", "").slice(0, 18);
  return `TUNU-${mode.toUpperCase().replaceAll("_", "-")}-${Date.now()}-${suffix}`;
}

export async function POST(request: Request) {
  const crossSite = rejectCrossSiteMutation(request);
  if (crossSite) return crossSite;

  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const env = await getCloudflareEnv();
  const restricted = await rejectRestrictedAccount(env.DB, session.user.id);
  if (restricted) return restricted;

  if (!env.PAYSTACK_SECRET_KEY?.trim()) {
    return NextResponse.json({ error: "Payments are not configured yet." }, { status: 503 });
  }

  const appSettings = await getAppSettings(env.DB);
  if (!appSettings.plusEnabled) {
    return NextResponse.json({ error: "TUNU+ is temporarily unavailable." }, { status: 403 });
  }

  const body = await request.json().catch(() => ({})) as { mode?: string };
  const mode = String(body.mode || "");
  if (!isCheckoutMode(mode)) {
    return NextResponse.json({ error: "Choose a valid payment option." }, { status: 400 });
  }

  const profile = await env.DB.prepare(
    "SELECT country_code FROM profiles WHERE user_id = ? LIMIT 1",
  ).bind(session.user.id).first<{ country_code: string | null }>();

  const countryCode = String(profile?.country_code || "").toUpperCase();
  if (countryCode !== "KE") {
    return NextResponse.json(
      { error: "Paystack checkout is currently available for Kenya accounts." },
      { status: 400 },
    );
  }

  const email = String(session.user.email || "").trim().toLowerCase();
  if (!email) {
    return NextResponse.json({ error: "Your account does not have an email address." }, { status: 400 });
  }

  const option = OPTIONS[mode];
  const plan = planForMode(env, mode);
  if (mode.startsWith("card_") && !plan) {
    return NextResponse.json(
      { error: `${option.label} card billing has not been configured yet.` },
      { status: 503 },
    );
  }

  if (mode.startsWith("card_")) {
    const existing = await env.DB.prepare(
      "SELECT status FROM billing_subscriptions WHERE user_id = ? LIMIT 1",
    ).bind(session.user.id).first<{ status: string }>();
    if (existing && !["cancelled", "completed"].includes(existing.status)) {
      return NextResponse.json({
        error: "You already have a card subscription. Manage or cancel it from Billing, or use M-PESA to add prepaid days.",
      }, { status: 409 });
    }
  }

  const reference = makeReference(mode);
  const amount = Math.round(option.amountKes * 100);
  const now = Math.floor(Date.now() / 1000);
  const metadata = {
    tunu_user_id: session.user.id,
    billing_mode: mode,
    billing_label: option.label,
    access_days: option.accessDays,
  };

  await env.DB.prepare(`
    INSERT INTO billing_transactions (
      id, user_id, provider, reference, kind, currency, amount,
      status, access_days, metadata_json, created_at, updated_at
    )
    VALUES (?, ?, 'paystack', ?, ?, 'KES', ?, 'pending', ?, ?, ?, ?)
  `).bind(
    crypto.randomUUID(),
    session.user.id,
    reference,
    option.kind,
    amount,
    option.accessDays,
    JSON.stringify(metadata),
    now,
    now,
  ).run();

  try {
    const origin = env.APP_URL?.trim().replace(/\/+$/, "") || "https://jointunu.com";
    const initialized = await initializePaystackTransaction(env, {
      email,
      amount,
      currency: "KES",
      reference,
      callbackUrl: `${origin}/api/billing/paystack/callback`,
      channels: option.channels,
      plan,
      metadata,
    });

    return NextResponse.json({
      ok: true,
      authorizationUrl: initialized.data.authorization_url,
      reference: initialized.data.reference,
    });
  } catch (error) {
    await env.DB.prepare(
      "UPDATE billing_transactions SET status = 'failed', updated_at = ? WHERE reference = ?",
    ).bind(Math.floor(Date.now() / 1000), reference).run().catch(() => undefined);

    console.error("TUNU Paystack checkout initialization failed", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not start payment." },
      { status: 502 },
    );
  }
}
