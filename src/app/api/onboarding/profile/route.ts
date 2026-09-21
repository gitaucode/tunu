import { NextResponse } from "next/server";
import { tryTrackEvent } from "@/lib/analytics";
import { getAppSettings } from "@/lib/app-settings";
import { getAuth } from "@/lib/auth";
import { getCloudflareEnv } from "@/lib/cloudflare";
import {
  PROFILE_ATTRIBUTE_IDS,
  type StructuredProfileInput,
  zodiacFromDateOfBirth,
} from "@/lib/profile-attributes";
import { PROFILE_PROMPTS } from "@/lib/profile-prompts";
import { getProductSettings } from "@/lib/product-settings";
import { rejectCrossSiteMutation } from "@/lib/request-security";

const PROMPT_KEYS = new Set<string>(PROFILE_PROMPTS.map(([key]) => key));

type PromptInput = { promptKey?: string; answer?: string };

type OnboardingBody = StructuredProfileInput & {
  stage?: "basics" | "complete";
  displayName?: string;
  dateOfBirth?: string;
  city?: string;
  countryCode?: string;
  latitude?: number | null;
  longitude?: number | null;
  bio?: string;
  minAge?: number;
  maxAge?: number;
  maxDistanceKm?: number;
  interests?: string[];
  prompts?: PromptInput[];
};

function parsedDateOfBirth(dateOfBirth: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateOfBirth);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const dob = new Date(Date.UTC(year, month - 1, day));
  if (
    year < 1900 ||
    dob.getUTCFullYear() !== year ||
    dob.getUTCMonth() !== month - 1 ||
    dob.getUTCDate() !== day
  ) return null;
  return dob;
}

function isAdult(dateOfBirth: string) {
  const dob = parsedDateOfBirth(dateOfBirth);
  if (!dob) return false;
  const today = new Date();
  let age = today.getUTCFullYear() - dob.getUTCFullYear();
  const month = today.getUTCMonth() - dob.getUTCMonth();
  if (month < 0 || (month === 0 && today.getUTCDate() < dob.getUTCDate())) age -= 1;
  return age >= 18;
}

function uniqueAllowed(values: unknown, allowed: Set<string>) {
  if (!Array.isArray(values)) return [];
  return [...new Set(values.filter((value): value is string => typeof value === "string" && allowed.has(value)))];
}

function readCookie(request: Request, name: string) {
  const header = request.headers.get("cookie") || "";
  for (const part of header.split(";")) {
    const [key, ...value] = part.trim().split("=");
    if (key === name) return decodeURIComponent(value.join("="));
  }
  return "";
}

export async function POST(request: Request) {
  const crossSite = rejectCrossSiteMutation(request);
  if (crossSite) return crossSite;

  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const env = await getCloudflareEnv();
  const body = await request.json().catch(() => ({})) as OnboardingBody;
  const now = Math.floor(Date.now() / 1000);
  const existingProfile = await env.DB.prepare(
    "SELECT date_of_birth, profile_completed_at FROM profiles WHERE user_id = ? LIMIT 1",
  ).bind(session.user.id).first<{ date_of_birth: string; profile_completed_at: number | null }>();

  if (existingProfile?.profile_completed_at) {
    return NextResponse.json({ error: "Your profile is already complete. Edit it from your profile settings." }, { status: 409 });
  }

  if (body.stage === "basics") {
    const displayName = String(body.displayName || "").trim();
    const dateOfBirth = String(body.dateOfBirth || "");
    if (displayName.length < 2 || displayName.length > 40) {
      return NextResponse.json({ error: "Choose a display name between 2 and 40 characters." }, { status: 400 });
    }
    if (!isAdult(dateOfBirth)) {
      return NextResponse.json({ error: "TUNU is for women aged 18 and over." }, { status: 400 });
    }
    const zodiac = zodiacFromDateOfBirth(dateOfBirth);
    if (!zodiac) return NextResponse.json({ error: "Choose a valid date of birth." }, { status: 400 });

    await env.DB.batch([
      env.DB.prepare(`
        INSERT INTO profiles (user_id, display_name, date_of_birth, bio, updated_at)
        VALUES (?, ?, ?, '', ?)
        ON CONFLICT(user_id) DO UPDATE SET
          display_name = excluded.display_name,
          date_of_birth = excluded.date_of_birth,
          updated_at = excluded.updated_at
      `).bind(session.user.id, displayName, dateOfBirth, now),
      env.DB.prepare(`
        INSERT INTO profile_attributes (user_id, zodiac_sign, show_zodiac, updated_at)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(user_id) DO UPDATE SET
          zodiac_sign = excluded.zodiac_sign,
          show_zodiac = excluded.show_zodiac,
          updated_at = excluded.updated_at
      `).bind(session.user.id, zodiac.key, body.showZodiac === false ? 0 : 1, now),
    ]);
    return NextResponse.json({ ok: true, zodiac: `${zodiac.label} ${zodiac.symbol}` });
  }

  if (body.stage !== "complete" || !existingProfile) {
    return NextResponse.json({ error: "Complete your basic details first." }, { status: 400 });
  }

  const productSettings = await getProductSettings(env.DB);
  const city = String(body.city || "").trim();
  const countryCode = String(body.countryCode || "KE").trim().toUpperCase();
  const bio = String(body.bio || "").trim();
  const minAge = Number(body.minAge ?? productSettings.onboardingDefaultMinAge);
  const maxAge = Number(body.maxAge ?? productSettings.onboardingDefaultMaxAge);
  const maxDistanceKm = Number(body.maxDistanceKm ?? productSettings.onboardingDefaultDistanceKm);
  const hasCoords = Number.isFinite(body.latitude) && Number.isFinite(body.longitude);
  const latitude = hasCoords ? Number(body.latitude) : null;
  const longitude = hasCoords ? Number(body.longitude) : null;
  const datingIntentions = uniqueAllowed(body.datingIntentions, new Set<string>(productSettings.onboardingIntentionIds));
  const relationshipStyles = uniqueAllowed(body.relationshipStyles, PROFILE_ATTRIBUTE_IDS.relationshipStyles);
  const pets = uniqueAllowed(body.pets, PROFILE_ATTRIBUTE_IDS.pets);
  const languages = uniqueAllowed(body.languages, PROFILE_ATTRIBUTE_IDS.languages);
  const interests = uniqueAllowed(body.interests, new Set<string>(productSettings.onboardingInterestIds));
  const orientation = String(body.orientation || "");
  const orientationCustom = String(body.orientationCustom || "").trim();
  const drinking = String(body.drinking || "");
  const smoking = String(body.smoking || "");
  const activityLevel = String(body.activityLevel || "");
  const childrenStatus = String(body.childrenStatus || "");
  const familyPlans = String(body.familyPlans || "");
  const customLanguage = String(body.customLanguage || "").trim();
  const datingPrivacy = String(body.datingPrivacy || "");
  const prompts = (Array.isArray(body.prompts) ? body.prompts : []).map((prompt) => ({
    promptKey: String(prompt.promptKey || ""),
    answer: String(prompt.answer || "").trim(),
  }));

  if (
    (body.showOrientation !== undefined && typeof body.showOrientation !== "boolean") ||
    (body.showZodiac !== undefined && typeof body.showZodiac !== "boolean")
  ) {
    return NextResponse.json({ error: "Profile visibility choices are invalid." }, { status: 400 });
  }
  if (!datingIntentions.length) return NextResponse.json({ error: "Choose at least one dating intention." }, { status: 400 });
  if (!relationshipStyles.length) return NextResponse.json({ error: "Choose at least one relationship style." }, { status: 400 });
  if (!PROFILE_ATTRIBUTE_IDS.orientations.has(orientation)) return NextResponse.json({ error: "Choose how you describe yourself." }, { status: 400 });
  if (orientation === "self_describe" && (orientationCustom.length < 2 || orientationCustom.length > 60)) {
    return NextResponse.json({ error: "Add a short description for your identity." }, { status: 400 });
  }
  if (!city || city.length > 80 || !/^[A-Z]{2}$/.test(countryCode)) {
    return NextResponse.json({ error: "Add a valid city and country." }, { status: 400 });
  }
  if (hasCoords && (latitude! < -90 || latitude! > 90 || longitude! < -180 || longitude! > 180)) {
    return NextResponse.json({ error: "Location coordinates are invalid." }, { status: 400 });
  }
  if (!Number.isInteger(minAge) || !Number.isInteger(maxAge) || minAge < 18 || maxAge < minAge || maxAge > 99) {
    return NextResponse.json({ error: "Check your preferred age range." }, { status: 400 });
  }
  if (!Number.isFinite(maxDistanceKm) || maxDistanceKm < 1 || maxDistanceKm > 500) {
    return NextResponse.json({ error: "Distance must be between 1 and 500 km." }, { status: 400 });
  }
  if (interests.length < productSettings.onboardingMinInterests || interests.length > productSettings.onboardingMaxInterests) {
    return NextResponse.json({ error: `Choose between ${productSettings.onboardingMinInterests} and ${productSettings.onboardingMaxInterests} interests.` }, { status: 400 });
  }
  if (prompts.length !== 2 || new Set(prompts.map((prompt) => prompt.promptKey)).size !== 2) {
    return NextResponse.json({ error: "Choose and answer two different profile prompts." }, { status: 400 });
  }
  for (const prompt of prompts) {
    if (!PROMPT_KEYS.has(prompt.promptKey) || prompt.answer.length < 2 || prompt.answer.length > 180) {
      return NextResponse.json({ error: "Complete both prompt answers using 2 to 180 characters." }, { status: 400 });
    }
  }
  if (!PROFILE_ATTRIBUTE_IDS.drinking.has(drinking) || !PROFILE_ATTRIBUTE_IDS.smoking.has(smoking) || !PROFILE_ATTRIBUTE_IDS.activity.has(activityLevel)) {
    return NextResponse.json({ error: "Complete the lifestyle questions." }, { status: 400 });
  }
  if (!pets.length || !PROFILE_ATTRIBUTE_IDS.children.has(childrenStatus) || !PROFILE_ATTRIBUTE_IDS.familyPlans.has(familyPlans)) {
    return NextResponse.json({ error: "Complete the pets and family questions." }, { status: 400 });
  }
  if (!languages.length || (languages.includes("other") && (customLanguage.length < 2 || customLanguage.length > 60))) {
    return NextResponse.json({ error: "Choose your languages and name the other language." }, { status: 400 });
  }
  if (!PROFILE_ATTRIBUTE_IDS.datingPrivacy.has(datingPrivacy)) {
    return NextResponse.json({ error: "Choose a dating privacy preference." }, { status: 400 });
  }
  if (bio.length < 20 || bio.length > 500) {
    return NextResponse.json({ error: "Write a short bio between 20 and 500 characters." }, { status: 400 });
  }

  const photoCount = await env.DB.prepare("SELECT COUNT(*) AS count FROM profile_photos WHERE user_id = ?")
    .bind(session.user.id).first<{ count: number }>();
  if (Number(photoCount?.count || 0) < 2) {
    return NextResponse.json({ error: "Add at least two photos before finishing your profile." }, { status: 400 });
  }

  const zodiac = zodiacFromDateOfBirth(existingProfile.date_of_birth);
  const statements: ReturnType<typeof env.DB.prepare>[] = [
    env.DB.prepare(`
      UPDATE profiles SET city = ?, country_code = ?, latitude = ?, longitude = ?, bio = ?,
        dating_intention = ?, is_discoverable = 1, profile_completed_at = ?, updated_at = ?
      WHERE user_id = ?
    `).bind(city, countryCode, latitude, longitude, bio, datingIntentions[0], now, now, session.user.id),
    env.DB.prepare(`
      INSERT INTO dating_preferences (user_id, min_age, max_age, max_distance_km, updated_at)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET min_age = excluded.min_age, max_age = excluded.max_age,
        max_distance_km = excluded.max_distance_km, updated_at = excluded.updated_at
    `).bind(session.user.id, minAge, maxAge, maxDistanceKm, now),
    env.DB.prepare(`
      INSERT INTO profile_attributes
        (user_id, orientation, orientation_custom, show_orientation, zodiac_sign, show_zodiac,
         drinking, smoking, activity_level, children_status, family_plans, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET orientation = excluded.orientation,
        orientation_custom = excluded.orientation_custom, show_orientation = excluded.show_orientation,
        zodiac_sign = excluded.zodiac_sign, show_zodiac = excluded.show_zodiac,
        drinking = excluded.drinking, smoking = excluded.smoking,
        activity_level = excluded.activity_level, children_status = excluded.children_status,
        family_plans = excluded.family_plans, updated_at = excluded.updated_at
    `).bind(session.user.id, orientation, orientation === "self_describe" ? orientationCustom : null,
      orientation !== "prefer_not_say" && body.showOrientation === true ? 1 : 0, zodiac?.key || null, body.showZodiac === false ? 0 : 1,
      drinking, smoking, activityLevel, childrenStatus, familyPlans, now),
    env.DB.prepare(`
      INSERT INTO profile_sensitive_preferences (user_id, dating_privacy, updated_at)
      VALUES (?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET dating_privacy = excluded.dating_privacy, updated_at = excluded.updated_at
    `).bind(session.user.id, datingPrivacy, now),
    env.DB.prepare("DELETE FROM profile_dating_intentions WHERE user_id = ?").bind(session.user.id),
    env.DB.prepare("DELETE FROM profile_relationship_styles WHERE user_id = ?").bind(session.user.id),
    env.DB.prepare("DELETE FROM profile_pets WHERE user_id = ?").bind(session.user.id),
    env.DB.prepare("DELETE FROM profile_languages WHERE user_id = ?").bind(session.user.id),
    env.DB.prepare("DELETE FROM profile_interests WHERE user_id = ?").bind(session.user.id),
    env.DB.prepare("DELETE FROM profile_prompts WHERE user_id = ?").bind(session.user.id),
    ...datingIntentions.map((value, position) => env.DB.prepare(
      "INSERT INTO profile_dating_intentions (user_id, intention, position) VALUES (?, ?, ?)",
    ).bind(session.user.id, value, position)),
    ...relationshipStyles.map((value) => env.DB.prepare(
      "INSERT INTO profile_relationship_styles (user_id, relationship_style) VALUES (?, ?)",
    ).bind(session.user.id, value)),
    ...pets.map((value) => env.DB.prepare(
      "INSERT INTO profile_pets (user_id, pet_preference) VALUES (?, ?)",
    ).bind(session.user.id, value)),
    ...languages.map((value) => env.DB.prepare(
      "INSERT INTO profile_languages (user_id, language, custom_label) VALUES (?, ?, ?)",
    ).bind(session.user.id, value, value === "other" ? customLanguage : null)),
    ...interests.map((value) => env.DB.prepare(
      "INSERT INTO profile_interests (user_id, interest_id) VALUES (?, ?)",
    ).bind(session.user.id, value)),
    ...prompts.map((prompt, position) => env.DB.prepare(`
      INSERT INTO profile_prompts (id, user_id, prompt_key, answer, position) VALUES (?, ?, ?, ?, ?)
    `).bind(crypto.randomUUID(), session.user.id, prompt.promptKey, prompt.answer, position)),
  ];

  await env.DB.batch(statements);

  const appSettings = await getAppSettings(env.DB);
  let referralQualified = false;
  const referralCode = readCookie(request, "tunu_ref").trim().toUpperCase();
  if (appSettings.referralsEnabled && referralCode) {
    try {
      const inviter = await env.DB.prepare(`
        SELECT rc.user_id FROM referral_codes rc
        JOIN users u ON u.id = rc.user_id
        JOIN profiles p ON p.user_id = rc.user_id
        WHERE rc.code = ? COLLATE NOCASE AND u.status = 'active'
          AND p.profile_completed_at IS NOT NULL LIMIT 1
      `).bind(referralCode).first<{ user_id: string }>();
      const existingReferral = await env.DB.prepare("SELECT id FROM referrals WHERE invited_user_id = ? LIMIT 1")
        .bind(session.user.id).first<{ id: string }>();
      if (inviter?.user_id && inviter.user_id !== session.user.id && !existingReferral) {
        const rewardSeconds = appSettings.referralRewardDays * 24 * 60 * 60;
        await env.DB.batch([
          env.DB.prepare(`INSERT INTO referrals
            (id, inviter_user_id, invited_user_id, code, status, reward_days, created_at, qualified_at)
            VALUES (?, ?, ?, ?, 'qualified', ?, ?, ?)`)
            .bind(crypto.randomUUID(), inviter.user_id, session.user.id, referralCode, appSettings.referralRewardDays, now, now),
          env.DB.prepare(`INSERT INTO tunu_plus_entitlements (user_id, plus_until, last_source, updated_at)
            VALUES (?, ?, 'referral', ?) ON CONFLICT(user_id) DO UPDATE SET
            plus_until = MAX(tunu_plus_entitlements.plus_until, ?) + ?, last_source = 'referral', updated_at = excluded.updated_at`)
            .bind(inviter.user_id, now + rewardSeconds, now, now, rewardSeconds),
          env.DB.prepare(`INSERT INTO tunu_plus_entitlements (user_id, plus_until, last_source, updated_at)
            VALUES (?, ?, 'referral', ?) ON CONFLICT(user_id) DO UPDATE SET
            plus_until = MAX(tunu_plus_entitlements.plus_until, ?) + ?, last_source = 'referral', updated_at = excluded.updated_at`)
            .bind(session.user.id, now + rewardSeconds, now, now, rewardSeconds),
        ]);
        referralQualified = true;
      }
    } catch (error) {
      console.error("TUNU referral reward failed", error);
    }
  }

  await tryTrackEvent(env, {
    userId: session.user.id,
    name: "onboarding_completed",
    properties: { interestCount: interests.length, promptCount: prompts.length },
    dedupeKey: `onboarding_completed:${session.user.id}`,
  });
  if (referralQualified) {
    await tryTrackEvent(env, { userId: session.user.id, name: "referral_completed", dedupeKey: `referral_completed:${session.user.id}` });
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set("tunu_ref", "", { path: "/", maxAge: 0 });
  return response;
}
