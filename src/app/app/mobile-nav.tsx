"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "./app-nav";
import styles from "./shell.module.css";

type Item = { label: string; href: string; icon: "discover" | "likes" | "matches" | "messages" | "profile"; badge?: number };

export default function MobileNav({ incomingLikes, unreadMessages }: { incomingLikes: number; unreadMessages: number }) {
  const pathname = usePathname();
  const items: Item[] = [
    { label: "Discover", href: "/app/discover", icon: "discover" },
    { label: "Interests", href: "/app/likes", icon: "likes", badge: incomingLikes },
    { label: "Matches", href: "/app/matches", icon: "matches" },
    { label: "Messages", href: "/app/messages", icon: "messages", badge: unreadMessages },
    { label: "Profile", href: "/app/profile", icon: "profile" },

  ];

  return (
    <nav className={styles.mobileNav} aria-label="Violet mobile navigation">
      {items.map((item) => {
        const active = pathname.startsWith(item.href);
        return (
          <Link prefetch={false} aria-current={active ? "page" : undefined} key={item.href} href={item.href} className={active ? styles.mobileLinkActive : styles.mobileLink}>
            <span className={styles.mobileIcon} aria-hidden="true"><Icon name={item.icon} /></span>
            <span className={styles.mobileLabel}>{item.label}</span>
            {item.badge ? <b className={styles.mobileBadge}>{item.badge > 9 ? "9+" : item.badge}</b> : null}
          </Link>
        );
      })}
    </nav>
  );
}
