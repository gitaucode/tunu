import Link from "next/link";
import { redirect } from "next/navigation";
import { Bell, Heart, MessageCircle, Send, Sparkles } from "lucide-react";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { getCurrentSession } from "@/lib/session";
import { INTRODUCTION_TEMPLATES, type IntroductionTemplateKey } from "@/lib/introductions";
import NotificationReadMarker from "./notification-read-marker";
import styles from "./notifications.module.css";

type Row = {
  id: string;
  type: "like" | "introduction" | "match" | "message" | string;
  payload_json: string;
  read_at: number | null;
  created_at: number;
  actor_name: string | null;
  actor_photo_id: string | null;
};

function relativeTime(timestamp: number) {
  const seconds = Math.max(0, Math.floor(Date.now() / 1000) - timestamp);
  if (seconds < 60) return "Now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h`;
  if (seconds < 604800) return `${Math.floor(seconds / 86400)}d`;
  return new Date(timestamp * 1000).toLocaleDateString([], { month: "short", day: "numeric" });
}

function parsePayload(value: string) {
  try { return JSON.parse(value) as Record<string, string>; } catch { return {}; }
}

function presentation(row: Row) {
  const payload = parsePayload(row.payload_json);
  if (row.type === "message") return {
    icon: MessageCircle,
    title: `New message${row.actor_name ? ` from ${row.actor_name}` : ""}`,
    copy: "Open the conversation when you’re ready.",
    href: payload.conversationId ? `/app/messages?conversation=${encodeURIComponent(payload.conversationId)}` : "/app/messages",
  };
  if (row.type === "match") return {
    icon: Sparkles,
    title: row.actor_name ? `You matched with ${row.actor_name}` : "You have a new match",
    copy: "Mutual interest. The good part starts here.",
    href: payload.conversationId ? `/app/messages?conversation=${encodeURIComponent(payload.conversationId)}` : "/app/matches",
  };
  if (row.type === "introduction") {
    const templateKey = payload.templateKey as IntroductionTemplateKey | undefined;
    const introduction = templateKey && templateKey in INTRODUCTION_TEMPLATES
      ? INTRODUCTION_TEMPLATES[templateKey]
      : null;
    return {
      icon: Send,
      title: row.actor_name ? `${row.actor_name} sent an introduction` : "You received an introduction",
      copy: introduction ? `“${introduction}”` : "See who reached out before matching.",
      href: "/app/matches?tab=likes",
    };
  }
  return {
    icon: Heart,
    title: row.actor_name ? `${row.actor_name} likes you` : "Someone likes you",
    copy: "See whether the feeling is mutual.",
    href: "/app/matches?tab=likes",
  };
}

export default async function NotificationsPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");

  const env = await getCloudflareEnv();
  const result = await env.DB.prepare(`
    SELECT n.id, n.type, n.payload_json, n.read_at, n.created_at,
      p.display_name AS actor_name,
      pp.id AS actor_photo_id
    FROM notifications n
    LEFT JOIN profiles p ON p.user_id = COALESCE(
      json_extract(n.payload_json, '$.senderId'),
      json_extract(n.payload_json, '$.otherUserId')
    )
    LEFT JOIN profile_photos pp ON pp.user_id = p.user_id AND pp.is_primary = 1
    WHERE n.user_id = ?
    ORDER BY n.created_at DESC
    LIMIT 100
  `).bind(session.user.id).all<Row>();

  const rows = result.results;
  const hasUnread = rows.some((row) => !row.read_at);

  return (
    <main className={styles.page}>
      <NotificationReadMarker hasUnread={hasUnread} />
      <header className={styles.header}>
        <div><span>ACTIVITY</span><h1>Notifications</h1></div>
        {hasUnread ? <b>New</b> : null}
      </header>

      {rows.length ? (
        <section className={styles.list} aria-label="Notifications">
          {rows.map((row) => {
            const item = presentation(row);
            const Icon = item.icon;
            return (
              <Link href={item.href} className={row.read_at ? styles.item : styles.itemUnread} key={row.id}>
                <span className={styles.avatar}>
                  {row.actor_photo_id ? <img src={`/api/photos/${row.actor_photo_id}`} alt="" /> : <Icon size={20} strokeWidth={1.8} />}
                </span>
                <span className={styles.copy}>
                  <strong>{item.title}</strong>
                  <small>{item.copy}</small>
                </span>
                <time>{relativeTime(row.created_at)}</time>
                {!row.read_at ? <i aria-label="Unread" /> : null}
              </Link>
            );
          })}
        </section>
      ) : (
        <section className={styles.empty}>
          <span><Bell size={28} strokeWidth={1.7} /></span>
          <h2>Nothing new yet.</h2>
          <p>Likes, matches, introductions and messages will collect here.</p>
          <Link href="/app/meet">Go to Meet</Link>
        </section>
      )}
    </main>
  );
}
