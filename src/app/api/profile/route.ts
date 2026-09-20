import { NextResponse } from "next/server";
import { getAuth } from "@/lib/auth";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { rejectCrossSiteMutation, rejectRestrictedAccount } from "@/lib/request-security";
import { getTunuPlusStatus } from "@/lib/tunu-plus";

const ALLOWED_INTERESTS = new Set([
  "coffee", "books", "travel", "photography", "music", "movies", "art", "food",
  "fitness", "hiking", "beach", "gaming", "pets", "nightlife", "quiet_nights",
]);
const ALLOWED_INTENTIONS = new Set([
  "long_term", "long_open_short", "dating", "short_open_long", "casual", "friendship", "figuring_out",
]);
const ALLOWED_VISIBILITY = new Set(["public", "after_match", "approval_required"]);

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
    if (!ALLOWED_INTENTIONS.has(datingIntention)) {
      return NextResponse.json({ error: "Choose a valid dating intention." }, { status: 400 });
    }
    statements.push(env.DB.prepare("UPDATE profiles SET dating_intention = ?, updated_at = ? WHERE user_id = ?")
      .bind(datingIntention, now, session.user.id));
  }

  if (body.interests !== undefined) {
    const interests = [...new Set((body.interests || []).filter((id) => ALLOWED_INTERESTS.has(id)))];
    if (interests.length < 3 || interests.length > 10) {
      return NextResponse.json({ error: "Choose between 3 and 10 interests." }, { status: 400 });
    }
    statements.push(env.DB.prepare("DELETE FROM profile_interests WHERE user_id = ?").bind(session.user.id));
    for (const interestId of interests) {
      statements.push(env.DB.prepare("INSERT INTO profile_interests (user_id, interest_id) VALUES (?, ?)")
        .bind(session.user.id, interestId));
    }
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
