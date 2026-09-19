export type AppSettings = {
  maintenanceMode: boolean;
  maintenanceMessage: string;
  plusEnabled: boolean;
  referralsEnabled: boolean;
  replayEnabled: boolean;
  introductionsEnabled: boolean;
  seededProfilesEnabled: boolean;
  referralRewardDays: number;
  waitlistRewardDays: number;
};

export const DEFAULT_APP_SETTINGS: AppSettings = {
  maintenanceMode: false,
  maintenanceMessage: "TUNU is getting a quick tune-up. Please check back shortly.",
  plusEnabled: true,
  referralsEnabled: true,
  replayEnabled: true,
  introductionsEnabled: true,
  seededProfilesEnabled: true,
  referralRewardDays: 30,
  waitlistRewardDays: 30,
};

export const APP_SETTING_KEYS = [
  "maintenance_mode",
  "maintenance_message",
  "plus_enabled",
  "referrals_enabled",
  "replay_enabled",
  "introductions_enabled",
  "seeded_profiles_enabled",
  "referral_reward_days",
  "waitlist_reward_days",
] as const;

export type AppSettingKey = typeof APP_SETTING_KEYS[number];

function asBoolean(value: string | undefined, fallback: boolean) {
  if (value === "true" || value === "1") return true;
  if (value === "false" || value === "0") return false;
  return fallback;
}

function asInteger(value: string | undefined, fallback: number, min: number, max: number) {
  const parsed = Number(value);
  if (!Number.isInteger(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

export function appSettingsFromRows(rows: Array<{ key: string; value: string }>): AppSettings {
  const values = new Map(rows.map((row) => [row.key, row.value]));
  return {
    maintenanceMode: asBoolean(values.get("maintenance_mode"), DEFAULT_APP_SETTINGS.maintenanceMode),
    maintenanceMessage: values.get("maintenance_message")?.trim() || DEFAULT_APP_SETTINGS.maintenanceMessage,
    plusEnabled: asBoolean(values.get("plus_enabled"), DEFAULT_APP_SETTINGS.plusEnabled),
    referralsEnabled: asBoolean(values.get("referrals_enabled"), DEFAULT_APP_SETTINGS.referralsEnabled),
    replayEnabled: asBoolean(values.get("replay_enabled"), DEFAULT_APP_SETTINGS.replayEnabled),
    introductionsEnabled: asBoolean(values.get("introductions_enabled"), DEFAULT_APP_SETTINGS.introductionsEnabled),
    seededProfilesEnabled: asBoolean(values.get("seeded_profiles_enabled"), DEFAULT_APP_SETTINGS.seededProfilesEnabled),
    referralRewardDays: asInteger(values.get("referral_reward_days"), DEFAULT_APP_SETTINGS.referralRewardDays, 1, 365),
    waitlistRewardDays: asInteger(values.get("waitlist_reward_days"), DEFAULT_APP_SETTINGS.waitlistRewardDays, 0, 365),
  };
}

export async function getAppSettings(db: D1Database): Promise<AppSettings> {
  try {
    const rows = await db.prepare(
      "SELECT key, value FROM app_settings",
    ).all<{ key: string; value: string }>();
    return appSettingsFromRows(rows.results);
  } catch (error) {
    console.warn("TUNU app settings unavailable; using safe defaults.", error);
    return DEFAULT_APP_SETTINGS;
  }
}

export function serializeAppSetting(key: AppSettingKey, value: unknown) {
  if (key === "maintenance_message") {
    const message = String(value || "").trim();
    if (message.length < 5 || message.length > 240) throw new Error("Maintenance message must be between 5 and 240 characters.");
    return message;
  }

  if (key === "referral_reward_days") {
    const days = Number(value);
    if (!Number.isInteger(days) || days < 1 || days > 365) throw new Error("Referral reward must be between 1 and 365 days.");
    return String(days);
  }

  if (key === "waitlist_reward_days") {
    const days = Number(value);
    if (!Number.isInteger(days) || days < 0 || days > 365) throw new Error("Waitlist reward must be between 0 and 365 days.");
    return String(days);
  }

  if (typeof value !== "boolean") throw new Error("Toggle settings must be true or false.");
  return value ? "true" : "false";
}
