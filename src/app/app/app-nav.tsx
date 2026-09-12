"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "./shell.module.css";

type NavItem = {
  label: string;
  href: string;
  icon: "discover" | "likes" | "matches" | "messages" | "profile" | "settings";
  badge?: number;
};

function Icon({ name }: { name: NavItem["icon"] }) {
  if (name === "likes") return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.6l-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8Z" /></svg>;
  if (name === "matches") return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2 1.6 5.1L19 9l-5.4 1.9L12 16l-1.6-5.1L5 9l5.4-1.9L12 2Zm7 12 .9 2.9L23 18l-3.1 1.1L19 22l-.9-2.9L15 18l3.1-1.1L19 14Z" /></svg>;
  if (name === "messages") return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5.5h16v10H9l-5 4v-14Z" /></svg>;
  if (name === "profile") return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8c.8-4 3.2-6 7-6s6.2 2 7 6" /></svg>;
  if (name === "settings") return <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3" /><path d="M19 12a7 7 0 0 0-.1-1l2-1.5-2-3.4-2.4 1a7 7 0 0 0-1.8-1L14.4 3h-4.8l-.4 3.1a7 7 0 0 0-1.8 1l-2.4-1-2 3.4L5 11a7 7 0 0 0 0 2l-2 1.5 2 3.4 2.4-1a7 7 0 0 0 1.8 1l.4 3.1h4.8l.4-3.1a7 7 0 0 0 1.8-1l2.4 1 2-3.4L19 13a7 7 0 0 0 .1-1Z" /></svg>;
  return <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8" /><path d="m15.5 8.5-2.1 4.9-4.9 2.1 2.1-4.9 4.9-2.1Z" /></svg>;
}

export default function AppNav({ displayName, photoId, incomingLikes, unreadMessages }: { displayName: string; photoId: string | null; incomingLikes: number; unreadMessages: number }) {
  const pathname = usePathname();
  const nav: NavItem[] = [
    { label: "Discover", href: "/app/discover", icon: "discover" },
    { label: "Likes", href: "/app/likes", icon: "likes", badge: incomingLikes },
    { label: "Matches", href: "/app/matches", icon: "matches" },
    { label: "Messages", href: "/app/messages", icon: "messages", badge: unreadMessages },
    { label: "Profile", href: "/app/profile", icon: "profile" },
    { label: "Settings", href: "/app/settings", icon: "settings" },
  ];

  return (
    <>
      <nav className={styles.primaryNav} aria-label="Violet app navigation">
        {nav.map((item) => {
          const active = pathname.startsWith(item.href);
          return (
            <Link key={item.href} href={item.href} className={active ? styles.navLinkActive : styles.navLink}>
              <span className={styles.navIcon}><Icon name={item.icon} /></span>
              <span className={styles.navText}>{item.label}</span>
              {item.badge ? <span className={styles.navBadge}>{item.badge > 99 ? "99+" : item.badge}</span> : null}
            </Link>
          );
        })}
      </nav>

      <div className={styles.sidebarBottom}>
        <Link href="/#safety" className={styles.safetyLink}>
          <span className={styles.shield}>◇</span>
          <span><strong>Safety</strong><small>Help & community guidelines</small></span>
        </Link>

        <Link href="/app/profile" className={styles.userCard}>
          <span className={styles.userAvatar}>
            {photoId ? <img src={`/api/photos/${photoId}`} alt="" /> : displayName.charAt(0).toUpperCase()}
          </span>
          <span className={styles.userCopy}><strong>{displayName}</strong><small>View profile</small></span>
        </Link>
      </div>
    </>
  );
}
