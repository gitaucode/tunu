"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "./shell.module.css";

type Item = { label: string; href: string; icon: string; badge?: number };

export default function MobileNav({ incomingLikes, unreadMessages }: { incomingLikes: number; unreadMessages: number }) {
  const pathname = usePathname();
  const items: Item[] = [
    { label: "Discover", href: "/app/discover", icon: "⌁" },
    { label: "Likes", href: "/app/likes", icon: "♡", badge: incomingLikes },
    { label: "Matches", href: "/app/matches", icon: "✦" },
    { label: "Messages", href: "/app/messages", icon: "□", badge: unreadMessages },
    { label: "Profile", href: "/app/profile", icon: "○" },
    { label: "Settings", href: "/app/settings", icon: "⚙" },
  ];

  return (
    <nav className={styles.mobileNav} aria-label="Violet mobile navigation">
      {items.map((item) => {
        const active = pathname.startsWith(item.href);
        return (
          <Link key={item.href} href={item.href} className={active ? styles.mobileLinkActive : styles.mobileLink}>
            <span className={styles.mobileIcon} aria-hidden="true">{item.icon}</span>
            <span className={styles.mobileLabel}>{item.label}</span>
            {item.badge ? <b className={styles.mobileBadge}>{item.badge > 9 ? "9+" : item.badge}</b> : null}
          </Link>
        );
      })}
    </nav>
  );
}
