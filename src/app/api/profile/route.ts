import { NextResponse } from "next/server";
import { getAuth } from "@/lib/auth";
import { getCloudflareEnv } from "@/lib/cloudflare";

const ALLOWED_INTERESTS = new Set([
  "coffee", "books", "travel", "photography", "music", "movies", "art", "food",
  "fitness", "hiking", "beach", "gaming", "pets", "nightlife", "quiet_nights",
]);
const ALLOWED_INTENTIONS = new Set(["long_term", "dating", "casual", "friendship"]);
const ALLOWED_VISIBILITY = new Set(["public", "after_match", "approval_required"]);

export async function PATCH(request: Request) {
  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => ({})) as {
    bio?: string;
    datingIntention?: string;
    interests?: string[];
    photoVisibility?: string;
    isDiscoverable?: boolean;
    showDistance?: boolean;
  };

  const bio = String(body.bio || "").trim();
  const datingIntention = String(body.datingIntention || "").trim();
  const photoVisibility = String(body.photoVisibility || "public");
  const interests = [...new Set((body.interests || []).filter((id) => ALLOWED_INTERESTS.has(id)))];
  const isDiscoverable = body.isDiscoverable !== false;
  const showDistance = body.showDistance !== false;

  if (bio.length < 20 || bio.length > 500) {
    return NextResponse.json({ error: "Write a bio between 20 and 500 characters." }, { status: 400 });
  }
  if (!ALLOWED_INTENTIONS.has(datingIntention)) {
    return NextResponse.json({ error: "Choose a valid dating intention." }, { status: 400 });
  }
  if (interests.length < 3 || interests.length > 8) {
    return NextResponse.json({ error: "Choose between 3 and 8 interests." }, { status: 400 });
  }
  if (!ALLOWED_VISIBILITY.has(photoVisibility)) {
    return NextResponse.json({ error: "Choose a valid photo privacy setting." }, { status: 400 });
  }

  const env = await getCloudflareEnv();
  const now = Math.floor(Date.now() / 1000);
  const statements = [
    env.DB.prepare(`
      UPDATE profiles
      SET bio = ?, dating_intention = ?, is_discoverable = ?, show_distance = ?, updated_at = ?
      WHERE user_id = ?
    `).bind(bio, datingIntention, isDiscoverable ? 1 : 0, showDistance ? 1 : 0, now, session.user.id),
    env.DB.prepare("DELETE FROM profile_interests WHERE user_id = ?").bind(session.user.id),
    ...interests.map((interestId) =>
      env.DB.prepare("INSERT INTO profile_interests (user_id, interest_id) VALUES (?, ?)")
        .bind(session.user.id, interestId),
    ),
    env.DB.prepare("UPDATE profile_photos SET visibility = ? WHERE user_id = ? AND is_primary = 1")
      .bind(photoVisibility, session.user.id),
  ];

  await env.DB.batch(statements);
  return NextResponse.json({ ok: true });
}
