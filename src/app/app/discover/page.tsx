import Link from "next/link";
import { redirect } from "next/navigation";
import {
  BookOpen,
  Coffee,
  Heart,
  MapPin,
  MoonStar,
  Mountain,
  Palette,
  Plane,
  Sparkles,
} from "lucide-react";
import { getAppSettings } from "@/lib/app-settings";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { getCurrentSession } from "@/lib/session";
import styles from "./discover-hub.module.css";

function distanceKm(aLat: number, aLon: number, bLat: number, bLon: number) {
  const toRad = (value: number) => value * Math.PI / 180;
  const earthRadiusKm = 6371;
  const dLat = toRad(bLat - aLat);
  const dLon = toRad(bLon - aLon);
  const lat1 = toRad(aLat);
  const lat2 = toRad(bLat);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * earthRadiusKm * Math.asin(Math.sqrt(h));
}

type Candidate = {
  user_id: string;
  city: string | null;
  latitude: number | null;
  longitude: number | null;
  dating_intention: string | null;
  profile_completed_at: number | null;
  interest_ids: string | null;
  is_seeded: number;
};

type CategoryKey = "long-term" | "coffee" | "books" | "creatives" | "outdoors" | "travel" | "night-owls" | "nearby" | "new-here";

type Category = {
  key: CategoryKey;
  title: string;
  icon: typeof Heart;
  tone: string;
};

const categories: Category[] = [
  { key: "long-term", title: "Long-term", icon: Heart, tone: "rose" },
  { key: "coffee", title: "Coffee dates", icon: Coffee, tone: "sand" },
  { key: "books", title: "Book lovers", icon: BookOpen, tone: "lavender" },
  { key: "creatives", title: "Creatives", icon: Palette, tone: "violet" },
  { key: "outdoors", title: "Outdoors", icon: Mountain, tone: "mint" },
  { key: "travel", title: "Travel", icon: Plane, tone: "sky" },
  { key: "night-owls", title: "Night owls", icon: MoonStar, tone: "plum" },
  { key: "nearby", title: "Nearby", icon: MapPin, tone: "peach" },
  { key: "new-here", title: "New here", icon: Sparkles, tone: "lilac" },
];

function matchesCategory(candidate: Candidate & { distance: number | null }, key: CategoryKey, viewerCity: string | null) {
  const interests = new Set((candidate.interest_ids || "").split("||").filter(Boolean));
  if (key === "long-term") return ["life_partner", "long_term", "serious_dating"].includes(candidate.dating_intention || "");
  if (key === "coffee") return ["cafes", "coffee"].some((id) => interests.has(id));
  if (key === "books") return ["reading", "books"].some((id) => interests.has(id));
  if (key === "creatives") return ["photography", "art", "writing", "design", "fashion", "makeup", "dancing", "music", "movies"].some((id) => interests.has(id));
  if (key === "outdoors") return ["hiking", "running", "swimming", "cycling", "nature", "fitness", "beach"].some((id) => interests.has(id));
  if (key === "travel") return interests.has("travel");
  if (key === "night-owls") return ["clubbing", "live_music", "festivals", "karaoke", "nightlife"].some((id) => interests.has(id));
  if (key === "nearby") {
    if (candidate.distance != null) return candidate.distance <= 20;
    return Boolean(viewerCity && candidate.city && candidate.city.toLowerCase() === viewerCity.toLowerCase());
  }
  if (key === "new-here") {
    if (candidate.is_seeded || !candidate.profile_completed_at) return false;
    return candidate.profile_completed_at >= Math.floor(Date.now() / 1000) - 30 * 24 * 60 * 60;
  }
  return false;
}

function formatCount(count: number) {
  if (count < 1000) return String(count);
  const value = count / 1000;
  return `${value >= 10 ? Math.round(value) : value.toFixed(1).replace(".0", "")}K`;
}

export default async function DiscoverHubPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");

  const env = await getCloudflareEnv();
  const [viewer, candidates, appSettings] = await Promise.all([
    env.DB.prepare("SELECT city, latitude, longitude FROM profiles WHERE user_id = ?")
      .bind(session.user.id)
      .first<{ city: string | null; latitude: number | null; longitude: number | null }>(),
    env.DB.prepare(`
      SELECT
        p.user_id,
        p.city,
        p.latitude,
        p.longitude,
        p.dating_intention,
        p.profile_completed_at,
        p.is_seeded,
        (
          SELECT GROUP_CONCAT(pi.interest_id, '||')
          FROM profile_interests pi
          WHERE pi.user_id = p.user_id
        ) AS interest_ids
      FROM profiles p
      JOIN users u ON u.id = p.user_id
      WHERE p.user_id <> ?
        AND p.profile_completed_at IS NOT NULL
        AND p.is_discoverable = 1
        AND u.status = 'active'
        AND NOT EXISTS (
          SELECT 1 FROM blocks b
          WHERE (b.blocker_id = ? AND b.blocked_id = p.user_id)
             OR (b.blocker_id = p.user_id AND b.blocked_id = ?)
        )
        AND NOT EXISTS (SELECT 1 FROM likes l WHERE l.sender_id = ? AND l.recipient_id = p.user_id)
        AND NOT EXISTS (
          SELECT 1 FROM seeded_profile_actions spa
          WHERE spa.viewer_user_id = ? AND spa.seeded_user_id = p.user_id AND spa.action = 'interest'
        )
        AND (
          COALESCE((SELECT us.incognito_mode FROM user_settings us WHERE us.user_id = p.user_id), 0) = 0
          OR NOT EXISTS (
            SELECT 1 FROM tunu_plus_entitlements tpe
            WHERE tpe.user_id = p.user_id AND tpe.plus_until > unixepoch()
          )
          OR EXISTS (
            SELECT 1 FROM likes incognito_like
            WHERE incognito_like.sender_id = p.user_id AND incognito_like.recipient_id = ?
          )
        )
      ORDER BY p.profile_completed_at DESC
      LIMIT 120
    `).bind(session.user.id, session.user.id, session.user.id, session.user.id, session.user.id, session.user.id).all<Candidate>(),
    getAppSettings(env.DB),
  ]);

  const hasLocation = viewer?.latitude != null && viewer?.longitude != null;
  const availableCandidates = appSettings.seededProfilesEnabled ? candidates.results : candidates.results.filter((candidate) => !candidate.is_seeded);
  const ranked = availableCandidates.map((candidate) => ({
    ...candidate,
    distance: hasLocation && candidate.latitude != null && candidate.longitude != null
      ? distanceKm(viewer!.latitude!, viewer!.longitude!, candidate.latitude, candidate.longitude)
      : null,
  }));

  const categoryCounts = new Map(categories.map((category) => [
    category.key,
    ranked.filter((candidate) => matchesCategory(candidate, category.key, viewer?.city || null)).length,
  ]));

  return (
    <main className={styles.page}>
      <header className={styles.hero}>
        <h1>Discover</h1>
        <p>Find women by what you&apos;re looking for.</p>
      </header>

      <section className={styles.grid} aria-label="Discover categories">
        {categories.map((category) => {
          const Icon = category.icon;
          const count = categoryCounts.get(category.key) || 0;
          return (
            <Link
              key={category.key}
              href={`/app/meet?discover=${encodeURIComponent(category.key)}`}
              prefetch
              className={`${styles.card} ${styles[category.tone]}`}
              aria-label={`${category.title}, ${count} ${count === 1 ? "person" : "people"}`}
            >
              <span className={styles.visual} aria-hidden="true">
                <Icon size={58} strokeWidth={1.55} />
              </span>
              <span className={styles.cardMeta}>
                <strong>{category.title}</strong>
                <span>{formatCount(count)}</span>
              </span>
            </Link>
          );
        })}
      </section>
    </main>
  );
}
