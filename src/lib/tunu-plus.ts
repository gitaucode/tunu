import type { CloudflareEnv } from "@/lib/cloudflare";

export const REFERRAL_REWARD_DAYS = 30;

export const TUNU_PLUS_PRICES: Record<string, { currency: string; amount: number; locale: string }> = {
  KE: { currency: "KES", amount: 1500, locale: "en-KE" },
  UG: { currency: "UGX", amount: 45000, locale: "en-UG" },
  TZ: { currency: "TZS", amount: 30000, locale: "en-TZ" },
  RW: { currency: "RWF", amount: 17000, locale: "en-RW" },
  NG: { currency: "NGN", amount: 15500, locale: "en-NG" },
  GH: { currency: "GHS", amount: 135, locale: "en-GH" },
  ZA: { currency: "ZAR", amount: 190, locale: "en-ZA" },
  GB: { currency: "GBP", amount: 9, locale: "en-GB" },
  US: { currency: "USD", amount: 12, locale: "en-US" },
  CA: { currency: "CAD", amount: 16, locale: "en-CA" },
};

const DEFAULT_PRICE = { currency: "USD", amount: 12, locale: "en-US" };

export function getTunuPlusPrice(countryCode: string | null | undefined) {
  return TUNU_PLUS_PRICES[(countryCode || "").toUpperCase()] || DEFAULT_PRICE;
}

export function formatTunuPlusPrice(countryCode: string | null | undefined) {
  const price = getTunuPlusPrice(countryCode);
  return new Intl.NumberFormat(price.locale, {
    style: "currency",
    currency: price.currency,
    maximumFractionDigits: price.currency === "GBP" || price.currency === "USD" || price.currency === "CAD" ? 0 : 0,
  }).format(price.amount);
}

export async function getTunuPlusStatus(env: CloudflareEnv, userId: string) {
  const row = await env.DB.prepare(
    "SELECT plus_until, last_source FROM tunu_plus_entitlements WHERE user_id = ? LIMIT 1",
  ).bind(userId).first<{ plus_until: number; last_source: "referral" | "paid" | "promo" | "admin" }>();
  const now = Math.floor(Date.now() / 1000);
  return {
    active: Boolean(row && row.plus_until > now),
    plusUntil: row?.plus_until || null,
    source: row?.last_source || null,
  };
}

export async function extendTunuPlus(env: CloudflareEnv, userId: string, days: number, source: "referral" | "paid" | "promo" | "admin") {
  const now = Math.floor(Date.now() / 1000);
  const current = await env.DB.prepare(
    "SELECT plus_until FROM tunu_plus_entitlements WHERE user_id = ? LIMIT 1",
  ).bind(userId).first<{ plus_until: number }>();
  const base = Math.max(now, current?.plus_until || 0);
  const plusUntil = base + days * 24 * 60 * 60;
  await env.DB.prepare(`
    INSERT INTO tunu_plus_entitlements (user_id, plus_until, last_source, updated_at)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET
      plus_until = excluded.plus_until,
      last_source = excluded.last_source,
      updated_at = excluded.updated_at
  `).bind(userId, plusUntil, source, now).run();
  return plusUntil;
}

const REFERRAL_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function makeReferralCode(length = 6) {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes, (byte) => REFERRAL_ALPHABET[byte % REFERRAL_ALPHABET.length]).join("");
}

export async function ensureReferralCode(env: CloudflareEnv, userId: string) {
  const existing = await env.DB.prepare(
    "SELECT code FROM referral_codes WHERE user_id = ? LIMIT 1",
  ).bind(userId).first<{ code: string }>();
  if (existing?.code) return existing.code;

  for (let attempt = 0; attempt < 8; attempt += 1) {
    const code = makeReferralCode();
    try {
      await env.DB.prepare(
        "INSERT INTO referral_codes (user_id, code) VALUES (?, ?)",
      ).bind(userId, code).run();
      return code;
    } catch {
      const retryExisting = await env.DB.prepare(
        "SELECT code FROM referral_codes WHERE user_id = ? LIMIT 1",
      ).bind(userId).first<{ code: string }>();
      if (retryExisting?.code) return retryExisting.code;
    }
  }

  throw new Error("Could not generate a referral code");
}
