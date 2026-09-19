import { NextResponse } from "next/server";
import { getAuth } from "@/lib/auth";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { getProductSettings } from "@/lib/product-settings";
import { rejectCrossSiteMutation } from "@/lib/request-security";

function isAdult(dateOfBirth: string) {
  const dob = new Date(`${dateOfBirth}T00:00:00Z`);
  if (Number.isNaN(dob.getTime())) return false;
  const today = new Date();
  let age = today.getUTCFullYear() - dob.getUTCFullYear();
  const month = today.getUTCMonth() - dob.getUTCMonth();
  if (month < 0 || (month === 0 && today.getUTCDate() < dob.getUTCDate())) age -= 1;
  return age >= 18;
}

export async function POST(request: Request) {
  const crossSite = rejectCrossSiteMutation(request);
  if (crossSite) return crossSite;

  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const env = await getCloudflareEnv();
  const productSettings = await getProductSettings(env.DB);
  const existingProfile = await env.DB.prepare(
    "SELECT profile_completed_at FROM profiles WHERE user_id = ? LIMIT 1",
  ).bind(session.user.id).first<{ profile_completed_at: number | null }>();
  if (existingProfile?.profile_completed_at) {
    return NextResponse.json({ error: "Your profile is already complete. Edit it from your profile settings." }, { status: 409 });
  }

  const body = await request.json().catch(() => ({})) as {
    displayName?: string;
    dateOfBirth?: string;
    city?: string;
    countryCode?: string;
    latitude?: number | null;
    longitude?: number | null;
    bio?: string;
    datingIntention?: string;
    minAge?: number;
    maxAge?: number;
    maxDistanceKm?: number;
    interests?: string[];
    promptKey?: string | null;
    promptAnswer?: string | null;
  };

  const displayName = body.displayName?.trim() || "";
  const dateOfBirth = body.dateOfBirth || "";
  const city = body.city?.trim() || "";
  const countryCode = (body.countryCode?.trim() || "KE").toUpperCase();
  const bio = body.bio?.trim() || "";
  const datingIntention = body.datingIntention?.trim() || "";
  const minAge = Number(body.minAge ?? productSettings.onboardingDefaultMinAge);
  const maxAge = Number(body.maxAge ?? productSettings.onboardingDefaultMaxAge);
  const maxDistanceKm = Number(body.maxDistanceKm ?? productSettings.onboardingDefaultDistanceKm);
  const allowedInterests = new Set<string>(productSettings.onboardingInterestIds);
  const interests = [...new Set((body.interests || []).filter((id) => allowedInterests.has(id)))];
  const promptKey = body.promptKey?.trim() || "";
  const promptAnswer = body.promptAnswer?.trim() || "";
  const hasCoords = Number.isFinite(body.latitude) && Number.isFinite(body.longitude);
  const latitude = hasCoords ? Number(body.latitude) : null;
  const longitude = hasCoords ? Number(body.longitude) : null;

  if (displayName.length < 2 || displayName.length > 40) {
    return NextResponse.json({ error: "Choose a display name between 2 and 40 characters." }, { status: 400 });
  }
  if (!isAdult(dateOfBirth)) {
    return NextResponse.json({ error: "TUNU is for women aged 18 and over." }, { status: 400 });
  }
  if (!city || city.length > 80) {
    return NextResponse.json({ error: "Add your city." }, { status: 400 });
  }
  if (!/^[A-Z]{2}$/.test(countryCode)) {
    return NextResponse.json({ error: "Choose a valid country." }, { status: 400 });
  }
  if (hasCoords && (latitude! < -90 || latitude! > 90 || longitude! < -180 || longitude! > 180)) {
    return NextResponse.json({ error: "Location coordinates are invalid." }, { status: 400 });
  }
  if (bio.length < 20 || bio.length > 500) {
    return NextResponse.json({ error: "Write a short bio between 20 and 500 characters." }, { status: 400 });
  }
  if (!new Set<string>(productSettings.onboardingIntentionIds).has(datingIntention)) {
    return NextResponse.json({ error: "Choose a valid dating intention." }, { status: 400 });
  }
  if (promptAnswer.length > 280) {
    return NextResponse.json({ error: "Keep your prompt answer under 280 characters." }, { status: 400 });
  }
  if (!Number.isInteger(minAge) || !Number.isInteger(maxAge) || minAge < 18 || maxAge < minAge || maxAge > 99) {
    return NextResponse.json({ error: "Check your preferred age range." }, { status: 400 });
  }
  if (!Number.isFinite(maxDistanceKm) || maxDistanceKm < 1 || maxDistanceKm > 500) {
    return NextResponse.json({ error: "Distance must be between 1 and 500 km." }, { status: 400 });
  }
  if (interests.length < productSettings.onboardingMinInterests || interests.length > productSettings.onboardingMaxInterests) {
    return NextResponse.json({
      error: `Choose between ${productSettings.onboardingMinInterests} and ${productSettings.onboardingMaxInterests} interests.`,
    }, { status: 400 });
  }
  if (promptAnswer && promptKey !== productSettings.onboardingPromptKey) {
    return NextResponse.json({ error: "Choose the current TUNU profile prompt." }, { status: 400 });
  }

  const now = Math.floor(Date.now() / 1000);

  const statements = [
    env.DB.prepare(`
      INSERT INTO profiles (user_id, display_name, date_of_birth, city, country_code, latitude, longitude, bio, dating_intention, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET
        display_name = excluded.display_name,
        date_of_birth = excluded.date_of_birth,
        city = excluded.city,
        country_code = excluded.country_code,
        latitude = excluded.latitude,
        longitude = excluded.longitude,
        bio = excluded.bio,
        dating_intention = excluded.dating_intention,
        updated_at = excluded.updated_at
    `).bind(session.user.id, displayName, dateOfBirth, city, countryCode, latitude, longitude, bio, datingIntention, now),
    env.DB.prepare(`
      INSERT INTO dating_preferences (user_id, min_age, max_age, max_distance_km, updated_at)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET
        min_age = excluded.min_age,
        max_age = excluded.max_age,
        max_distance_km = excluded.max_distance_km,
        updated_at = excluded.updated_at
    `).bind(session.user.id, minAge, maxAge, maxDistanceKm, now),
    env.DB.prepare("DELETE FROM profile_interests WHERE user_id = ?").bind(session.user.id),
    env.DB.prepare("DELETE FROM profile_prompts WHERE user_id = ?").bind(session.user.id),
    ...interests.map((interestId) =>
      env.DB.prepare("INSERT INTO profile_interests (user_id, interest_id) VALUES (?, ?)").bind(session.user.id, interestId),
    ),
  ];

  if (promptKey === productSettings.onboardingPromptKey && promptAnswer) {
    statements.push(
      env.DB.prepare(`
        INSERT INTO profile_prompts (id, user_id, prompt_key, answer, position)
        VALUES (?, ?, ?, ?, 0)
      `).bind(crypto.randomUUID(), session.user.id, productSettings.onboardingPromptKey, promptAnswer),
    );
  }

  await env.DB.batch(statements);
  return NextResponse.json({ ok: true });
}
