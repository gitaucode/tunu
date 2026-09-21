import { NextResponse } from "next/server";
import { getAuth } from "@/lib/auth";
import { getCloudflareEnv } from "@/lib/cloudflare";
import {
  MAX_PROFILE_INTERESTS,
  MIN_PROFILE_INTERESTS,
  PROFILE_ATTRIBUTE_IDS,
  type StructuredProfileInput,
} from "@/lib/profile-attributes";
import { rejectCrossSiteMutation, rejectRestrictedAccount } from "@/lib/request-security";
import { getTunuPlusStatus } from "@/lib/tunu-plus";

const ALLOWED_VISIBILITY = new Set(["public", "after_match", "approval_required"]);

function uniqueAllowed(values: unknown, allowed: Set<string>) {
  if (!Array.isArray(values)) return [];
  return [...new Set(values.filter((value): value is string => typeof value === "string" && allowed.has(value)))];
}

type ProfilePatch = {
  displayName?: string;
  city?: string;
  latitude?: number;
  longitude?: number;
  bio?: string;
  datingIntention?: string;
  interests?: string[];
  photoVisibility?: string;
  isDiscoverable?: boolean;
  showDistance?: boolean;
  allowIntroductions?: boolean;
  incognitoMode?: boolean;
  structuredProfile?: StructuredProfileInput;
};

export async function PATCH(request: Request) {
  const crossSite = rejectCrossSiteMutation(request);
  if (crossSite) return crossSite;

  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const env = await getCloudflareEnv();
  const restricted = await rejectRestrictedAccount(env.DB, session.user.id);
  if (restricted) return restricted;

  const body = await request.json().catch(() => ({})) as ProfilePatch;
  const now = Math.floor(Date.now() / 1000);
  const statements: ReturnType<typeof env.DB.prepare>[] = [];

  if (body.displayName !== undefined) {
    const displayName = String(body.displayName).trim();
    if (displayName.length < 2 || displayName.length > 40) {
      return NextResponse.json({ error: "Choose a display name between 2 and 40 characters." }, { status: 400 });
    }
    statements.push(env.DB.prepare("UPDATE profiles SET display_name = ?, updated_at = ? WHERE user_id = ?")
      .bind(displayName, now, session.user.id));
  }

  if (body.city !== undefined) {
    const city = String(body.city).trim();
    if (!city || city.length > 80) {
      return NextResponse.json({ error: "Add a valid city." }, { status: 400 });
    }
    const existing = await env.DB.prepare("SELECT city FROM profiles WHERE user_id = ?")
      .bind(session.user.id)
      .first<{ city: string | null }>();
    const cityChanged = (existing?.city || "").trim().toLowerCase() !== city.toLowerCase();
    if (cityChanged) {
      statements.push(env.DB.prepare("UPDATE profiles SET city = ?, latitude = NULL, longitude = NULL, updated_at = ? WHERE user_id = ?")
        .bind(city, now, session.user.id));
    } else {
      statements.push(env.DB.prepare("UPDATE profiles SET city = ?, updated_at = ? WHERE user_id = ?")
        .bind(city, now, session.user.id));
    }
  }

  if (body.latitude !== undefined || body.longitude !== undefined) {
    const latitude = Number(body.latitude);
    const longitude = Number(body.longitude);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
      return NextResponse.json({ error: "Location coordinates are invalid." }, { status: 400 });
    }
    statements.push(env.DB.prepare("UPDATE profiles SET latitude = ?, longitude = ?, updated_at = ? WHERE user_id = ?")
      .bind(latitude, longitude, now, session.user.id));
  }

  if (body.bio !== undefined) {
    const bio = String(body.bio).trim();
    if (bio.length < 20 || bio.length > 500) {
      return NextResponse.json({ error: "Write a bio between 20 and 500 characters." }, { status: 400 });
    }
    statements.push(env.DB.prepare("UPDATE profiles SET bio = ?, updated_at = ? WHERE user_id = ?")
      .bind(bio, now, session.user.id));
  }

  if (body.datingIntention !== undefined) {
    const datingIntention = String(body.datingIntention).trim();
    if (!PROFILE_ATTRIBUTE_IDS.datingIntentions.has(datingIntention)) {
      return NextResponse.json({ error: "Choose a valid dating intention." }, { status: 400 });
    }
    statements.push(env.DB.prepare("UPDATE profiles SET dating_intention = ?, updated_at = ? WHERE user_id = ?")
      .bind(datingIntention, now, session.user.id));
    statements.push(env.DB.prepare("DELETE FROM profile_dating_intentions WHERE user_id = ?").bind(session.user.id));
    statements.push(env.DB.prepare("INSERT INTO profile_dating_intentions (user_id, intention, position) VALUES (?, ?, 0)")
      .bind(session.user.id, datingIntention));
  }

  if (body.interests !== undefined) {
    const interests = uniqueAllowed(body.interests, PROFILE_ATTRIBUTE_IDS.interests);
    if (interests.length < MIN_PROFILE_INTERESTS || interests.length > MAX_PROFILE_INTERESTS) {
      return NextResponse.json({ error: `Choose between ${MIN_PROFILE_INTERESTS} and ${MAX_PROFILE_INTERESTS} interests.` }, { status: 400 });
    }
    statements.push(env.DB.prepare("DELETE FROM profile_interests WHERE user_id = ?").bind(session.user.id));
    for (const interestId of interests) {
      statements.push(env.DB.prepare("INSERT INTO profile_interests (user_id, interest_id) VALUES (?, ?)")
        .bind(session.user.id, interestId));
    }
  }

  if (body.structuredProfile !== undefined) {
    const input = body.structuredProfile;
    const datingIntentions = uniqueAllowed(input.datingIntentions, PROFILE_ATTRIBUTE_IDS.datingIntentions);
    const relationshipStyles = uniqueAllowed(input.relationshipStyles, PROFILE_ATTRIBUTE_IDS.relationshipStyles);
    const pets = uniqueAllowed(input.pets, PROFILE_ATTRIBUTE_IDS.pets);
    const languages = uniqueAllowed(input.languages, PROFILE_ATTRIBUTE_IDS.languages);
    const orientation = String(input.orientation || "");
    const orientationCustom = String(input.orientationCustom || "").trim();
    const drinking = String(input.drinking || "");
    const smoking = String(input.smoking || "");
    const activityLevel = String(input.activityLevel || "");
    const childrenStatus = String(input.childrenStatus || "");
    const familyPlans = String(input.familyPlans || "");
    const customLanguage = String(input.customLanguage || "").trim();
    const datingPrivacy = String(input.datingPrivacy || "");

    if (
      (input.showOrientation !== undefined && typeof input.showOrientation !== "boolean") ||
      (input.showZodiac !== undefined && typeof input.showZodiac !== "boolean")
    ) {
      return NextResponse.json({ error: "Profile visibility choices are invalid." }, { status: 400 });
    }
    if (!datingIntentions.length || !relationshipStyles.length) {
      return NextResponse.json({ error: "Choose at least one dating intention and relationship style." }, { status: 400 });
    }
    if (
      !PROFILE_ATTRIBUTE_IDS.orientations.has(orientation) ||
      (orientation === "self_describe" && (orientationCustom.length < 2 || orientationCustom.length > 60))
    ) {
      return NextResponse.json({ error: "Choose a valid identity description." }, { status: 400 });
    }
    if (!PROFILE_ATTRIBUTE_IDS.drinking.has(drinking) || !PROFILE_ATTRIBUTE_IDS.smoking.has(smoking) || !PROFILE_ATTRIBUTE_IDS.activity.has(activityLevel)) {
      return NextResponse.json({ error: "Complete the lifestyle fields." }, { status: 400 });
    }
    if (!pets.length || !PROFILE_ATTRIBUTE_IDS.children.has(childrenStatus) || !PROFILE_ATTRIBUTE_IDS.familyPlans.has(familyPlans)) {
      return NextResponse.json({ error: "Complete the pets and family fields." }, { status: 400 });
    }
    if (!languages.length || (languages.includes("other") && (customLanguage.length < 2 || customLanguage.length > 60))) {
      return NextResponse.json({ error: "Choose your languages and name the other language." }, { status: 400 });
    }
    if (!PROFILE_ATTRIBUTE_IDS.datingPrivacy.has(datingPrivacy)) {
      return NextResponse.json({ error: "Choose a dating privacy preference." }, { status: 400 });
    }

    statements.push(
      env.DB.prepare("UPDATE profiles SET dating_intention = ?, updated_at = ? WHERE user_id = ?")
        .bind(datingIntentions[0], now, session.user.id),
      env.DB.prepare(`
        INSERT INTO profile_attributes
          (user_id, orientation, orientation_custom, show_orientation, show_zodiac, drinking, smoking,
           activity_level, children_status, family_plans, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(user_id) DO UPDATE SET orientation = excluded.orientation,
          orientation_custom = excluded.orientation_custom, show_orientation = excluded.show_orientation,
          show_zodiac = excluded.show_zodiac, drinking = excluded.drinking, smoking = excluded.smoking,
          activity_level = excluded.activity_level, children_status = excluded.children_status,
          family_plans = excluded.family_plans, updated_at = excluded.updated_at
      `).bind(session.user.id, orientation, orientation === "self_describe" ? orientationCustom : null,
        orientation !== "prefer_not_say" && input.showOrientation === true ? 1 : 0, input.showZodiac === false ? 0 : 1,
        drinking, smoking, activityLevel, childrenStatus, familyPlans, now),
      env.DB.prepare(`
        INSERT INTO profile_sensitive_preferences (user_id, dating_privacy, updated_at)
        VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET
          dating_privacy = excluded.dating_privacy, updated_at = excluded.updated_at
      `).bind(session.user.id, datingPrivacy, now),
      env.DB.prepare("DELETE FROM profile_dating_intentions WHERE user_id = ?").bind(session.user.id),
      env.DB.prepare("DELETE FROM profile_relationship_styles WHERE user_id = ?").bind(session.user.id),
      env.DB.prepare("DELETE FROM profile_pets WHERE user_id = ?").bind(session.user.id),
      env.DB.prepare("DELETE FROM profile_languages WHERE user_id = ?").bind(session.user.id),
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
    );
  }

  if (body.photoVisibility !== undefined) {
    const photoVisibility = String(body.photoVisibility);
    if (!ALLOWED_VISIBILITY.has(photoVisibility)) {
      return NextResponse.json({ error: "Choose a valid photo privacy setting." }, { status: 400 });
    }
    statements.push(env.DB.prepare("UPDATE profile_photos SET visibility = ? WHERE user_id = ?")
      .bind(photoVisibility, session.user.id));
  }

  if (body.isDiscoverable !== undefined) {
    statements.push(env.DB.prepare("UPDATE profiles SET is_discoverable = ?, updated_at = ? WHERE user_id = ?")
      .bind(body.isDiscoverable ? 1 : 0, now, session.user.id));
  }

  if (body.showDistance !== undefined) {
    statements.push(env.DB.prepare("UPDATE profiles SET show_distance = ?, updated_at = ? WHERE user_id = ?")
      .bind(body.showDistance ? 1 : 0, now, session.user.id));
  }

  if (body.allowIntroductions !== undefined) {
    statements.push(env.DB.prepare(`
      INSERT INTO user_settings (user_id, allow_introductions, updated_at)
      VALUES (?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET
        allow_introductions = excluded.allow_introductions,
        updated_at = excluded.updated_at
    `).bind(session.user.id, body.allowIntroductions ? 1 : 0, now));
  }

  if (body.incognitoMode !== undefined) {
    if (body.incognitoMode) {
      const plusStatus = await getTunuPlusStatus(env, session.user.id);
      if (!plusStatus.active) {
        return NextResponse.json({ error: "Incognito mode is a TUNU+ feature." }, { status: 403 });
      }
    }

    statements.push(env.DB.prepare(`
      INSERT INTO user_settings (user_id, incognito_mode, updated_at)
      VALUES (?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET
        incognito_mode = excluded.incognito_mode,
        updated_at = excluded.updated_at
    `).bind(session.user.id, body.incognitoMode ? 1 : 0, now));
  }

  if (!statements.length) {
    return NextResponse.json({ error: "No profile changes supplied." }, { status: 400 });
  }

  await env.DB.batch(statements);
  return NextResponse.json({ ok: true });
}
