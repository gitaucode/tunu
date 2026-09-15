import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  ArrowUpRight,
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
import { getAuth } from "@/lib/auth";
import { getCloudflareEnv } from "@/lib/cloudflare";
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
  photo_id: string | null;
  interest_ids: string | null;
  is_seeded: number;
};

type CategoryKey = "long-term" | "coffee" | "books" | "creatives" | "outdoors" | "travel" | "night-owls" | "nearby" | "new-here";

type Category = {
  key: CategoryKey;
  title: string;
  eyebrow: string;
  description: string;
  icon: typeof Heart;
  tone: string;
};

const categories: Category[] = [
  { key: "long-term", title: "Long-term relationship", eyebrow: "LOOKING FOR SOMETHING REAL", description: "Meet women who are dating with a future in mind.", icon: Heart, tone: "rose" },
  { key: "coffee", title: "Coffee dates", eyebrow: "KEEP IT SIMPLE", description: "Start with a conversation, a coffee and see where it goes.", icon: Coffee, tone: "coffee" },
  { key: "books", title: "Book lovers", eyebrow: "SAME CHAPTER", description: "Find women who always have something worth reading nearby.", icon: BookOpen, tone: "book" },
  { key: "creatives", title: "Creatives", eyebrow: "MAKE SOMETHING", description: "Photography, art, music, film and people who love making things.", icon: Palette, tone: "violet" },
  { key: "outdoors", title: "Outdoors", eyebrow: "GET OUT THERE", description: "Hiking, fitness, beach days and plans that happen outside.", icon: Mountain, tone: "green" },
  { key: "travel", title: "Travel lovers", eyebrow: "GO SOMEWHERE", description: "For people collecting places, stories and the next trip idea.", icon: Plane, tone: "blue" },
  { key: "night-owls", title: "Night owls", eyebrow: "AFTER DARK", description: "Meet women who prefer late plans, nightlife and one more conversation.", icon: MoonStar, tone: "night" },
  { key: "nearby", title: "Nearby", eyebrow: "CLOSE TO HOME", description: "See people who are already within easy reach.", icon: MapPin, tone: "coral" },
  { key: "new-here", title: "New here", eyebrow: "FRESH FACES", description: "Meet people who have recently joined TUNU.", icon: Sparkles, tone: "lilac" },
];

function matchesCategory(candidate: Candidate & { distance: number | null }, key: CategoryKey, viewerCity: string | null) {
  const interests = new Set((candidate.interest_ids || "").split("||").filter(Boolean));
  if (key === "long-term") return candidate.dating_intention === "long_term" || candidate.dating_intention === "long_open_short";
  if (key === "coffee") return interests.has("coffee");
  if (key === "books") return interests.has("books");
  if (key === "creatives") return ["photography", "art", "music", "movies"].some((id) => interests.has(id));
  if (key === "outdoors") return ["hiking", "fitness", "beach"].some((id) => interests.has(id));
  if (key === "travel") return interests.has("travel");
  if (key === "night-owls") return interests.has("nightlife");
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

export default async function DiscoverHubPage() {
  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");

  const env = await getCloudflareEnv();
  const [viewer, candidates] = await Promise.all([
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
          SELECT pp.id
          FROM profile_photos pp
          WHERE pp.user_id = p.user_id AND pp.is_primary = 1 AND pp.visibility = 'public'
          LIMIT 1
        ) AS photo_id,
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
        AND NOT EXISTS (SELECT 1 FROM passes ps WHERE ps.sender_id = ? AND ps.recipient_id = p.user_id)
        AND NOT EXISTS (SELECT 1 FROM seeded_profile_actions spa WHERE spa.viewer_user_id = ? AND spa.seeded_user_id = p.user_id)
      ORDER BY p.profile_completed_at DESC
      LIMIT 120
    `).bind(session.user.id, session.user.id, session.user.id, session.user.id, session.user.id, session.user.id).all<Candidate>(),
  ]);

  const hasLocation = viewer?.latitude != null && viewer?.longitude != null;
  const ranked = candidates.results.map((candidate) => ({
    ...candidate,
    distance: hasLocation && candidate.latitude != null && candidate.longitude != null
      ? distanceKm(viewer!.latitude!, viewer!.longitude!, candidate.latitude, candidate.longitude)
      : null,
  }));

  const categoryStats = new Map(categories.map((category) => {
    const matches = ranked.filter((candidate) => matchesCategory(candidate, category.key, viewer?.city || null));
    const previewPhotoIds = [...new Set(matches.map((candidate) => candidate.photo_id).filter((id): id is string => Boolean(id)))].slice(0, 3);
    return [category.key, { count: matches.length, previewPhotoIds }];
  }));

  return (
    <main className={styles.page}>
      <header className={styles.hero}>
        <div>
          <span className={styles.kicker}>DISCOVER</span>
          <h1>Find people by what <em>pulls you in.</em></h1>
          <p>Browse by intent, interests and the kind of plans you actually want to make.</p>
        </div>
        <Link href="/app/swipe" className={styles.swipeLink}>Open Swipe <ArrowUpRight size={16} strokeWidth={1.8} /></Link>
      </header>

      <section className={styles.grid} aria-label="Discover categories">
        {categories.map((category, index) => {
          const Icon = category.icon;
          const stats = categoryStats.get(category.key)!;
          return (
            <Link
              key={category.key}
              href={`/app/swipe?discover=${encodeURIComponent(category.key)}`}
              className={`${styles.card} ${styles[category.tone]} ${index === 0 ? styles.featured : ""}`}
            >
              <span className={styles.icon}><Icon size={24} strokeWidth={1.8} /></span>
              <span className={styles.cardCopy}>
                <small>{category.eyebrow}</small>
                <strong>{category.title}</strong>
                <p>{category.description}</p>
                <span className={styles.memberRow}>
                  {stats.previewPhotoIds.length ? (
                    <span className={styles.avatars} aria-hidden="true">
                      {stats.previewPhotoIds.map((photoId) => <img key={photoId} src={`/api/photos/${photoId}`} alt="" />)}
                    </span>
                  ) : <span className={styles.avatarPlaceholder} aria-hidden="true"><Icon size={14} strokeWidth={1.8} /></span>}
                  <span className={styles.count}>{stats.count ? `${stats.count} ${stats.count === 1 ? "person" : "people"}` : "Explore"}</span>
                </span>
              </span>
            </Link>
          );
        })}
      </section>

      <section className={styles.footerNote}>
        <Sparkles size={18} strokeWidth={1.8} />
        <div><strong>Discover will keep getting smarter.</strong><p>As TUNU adds more lifestyle and personality details, they will become new ways to browse here.</p></div>
      </section>
    </main>
  );
}
