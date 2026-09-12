"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Compass,
  Heart,
  MessageCircle,
  Settings,
  Sparkles,
  UserRound,
} from "lucide-react";
import styles from "./shell.module.css";

type NavItem = {
  label: string;
  href: string;
  icon: "discover" | "likes" | "matches" | "messages" | "profile" | "settings";
  badge?: number;
};

export function Icon({ name }: { name: NavItem["icon"] }) {
  const props = { size: 20, strokeWidth: 1.8, absoluteStrokeWidth: true, "aria-hidden": true as const };
  if (name === "likes") return <Heart {...props} />;
  if (name === "matches") return <Sparkles {...props} />;
  if (name === "messages") return <MessageCircle {...props} />;
  if (name === "profile") return <UserRound {...props} />;
  if (name === "settings") return <Settings {...props} />;
  return <Compass {...props} />;
}

export default function AppNav({ displayName, photoId, incomingLikes, unreadMessages }: { displayName: string; photoId: string | null; incomingLikes: number; unreadMessages: number }) {
  const pathname = usePathname();
  const nav: NavItem[] = [
    { label: "Discover", href: "/app/discover", icon: "discover" },
    { label: "Likes", href: "/app/likes", icon: "likes", badge: incomingLikes },
    { label: "Matches", href: "/app/matches", icon: "matches" },
    { label: "Messages", href: "/app/messages", icon: "messages", badge: unreadMessages },
    { label: "Profile", href: "/app/profile", icon: "profile" },
  ];

  return (
    <>
      <nav className={styles.primaryNav} aria-label="Violet app navigation">
        {nav.map((item) => {
          const active = pathname.startsWith(item.href);
          return (
            <Link prefetch={false} aria-current={active ? "page" : undefined} key={item.href} href={item.href} className={active ? styles.navLinkActive : styles.navLink}>
              <span className={styles.navIcon}><Icon name={item.icon} /></span>
              <span className={styles.navText}>{item.label}</span>
              {item.badge ? <span className={styles.navBadge}>{item.badge > 99 ? "99+" : item.badge}</span> : null}
            </Link>
          );
        })}
      </nav>

      <div className={styles.headerActions}>
        <Link href="/#safety" className={styles.safetyLink}>Safety</Link>
        <Link href="/app/settings" className={styles.settingsLink} aria-label="Settings"><Icon name="settings" /></Link>
        <Link href="/app/profile" className={styles.userCard} aria-label={`Your profile, ${displayName}`}>
          <span className={styles.userAvatar}>{photoId ? <img src={`/api/photos/${photoId}`} alt="" /> : displayName.charAt(0).toUpperCase()}</span>
        </Link>
      </div>
    </>
  );
}
