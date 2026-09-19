import { NextResponse } from "next/server";
import { getAuth } from "@/lib/auth";
import { getAppSettings } from "@/lib/app-settings";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { initializePaystackTransaction } from "@/lib/paystack";
import { rejectCrossSiteMutation, rejectRestrictedAccount } from "@/lib/request-security";
import { getTunuPlusPrice } from "@/lib/tunu-plus";

const MODES = new Set(["card_monthly", "mpesa_30d"]);

function makeReference(mode: string) {
  const suffix = crypto.randomUUID().replaceAll("-", "").slice(0, 18);
  return `TUNU-${mode === "card_monthly" ? "CARD" : "MPESA"}-${Date.now()}-${suffix}`;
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
  if (!MODES.has(mode)) {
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

  const price = getTunuPlusPrice(countryCode);
  const email = String(session.user.email || "").trim().toLowerCase();
  if (!email) {
    return NextResponse.json({ error: "Your account does not have an email address." }, { status: 400 });
  }

  const plan = mode === "card_monthly" ? env.PAYSTACK_PLAN_KES_MONTHLY?.trim() : undefined;
  if (mode === "card_monthly" && !plan) {
    return NextResponse.json(
      { error: "Monthly card billing has not been configured yet." },
      { status: 503 },
    );
  }

  const reference = makeReference(mode);
  const amount = Math.round(price.amount * 100);
  const accessDays = mode === "mpesa_30d" ? 30 : null;
  const kind = mode === "card_monthly" ? "subscription_initial" : "prepaid";
  const now = Math.floor(Date.now() / 1000);
  const metadata = {
    tunu_user_id: session.user.id,
    billing_mode: mode,
    access_days: accessDays,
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
    kind,
    amount,
    accessDays,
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
      channels: mode === "card_monthly" ? ["card"] : ["mobile_money"],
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
