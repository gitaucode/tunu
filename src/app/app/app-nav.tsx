"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  Bell,
  Compass,
  Crown,
  Flame,
  LogOut,
  MessageCircle,
  MoreHorizontal,
  Settings,
  Sparkles,
  UserRound,
} from "lucide-react";
import { authClient } from "@/lib/auth-client";
import bellStyles from "./notification-bell.module.css";
import styles from "./shell.module.css";

type NavItem = {
  label: string;
  href: string;
  icon: "swipe" | "discover" | "matches" | "messages" | "profile" | "settings";
  badge?: number;
};

export function Icon({ name }: { name: NavItem["icon"] }) {
  const props = { size: 20, strokeWidth: 1.8, absoluteStrokeWidth: true, "aria-hidden": true as const };
  if (name === "swipe") return <Flame {...props} />;
  if (name === "matches") return <Sparkles {...props} />;
  if (name === "messages") return <MessageCircle {...props} />;
  if (name === "profile") return <UserRound {...props} />;
  if (name === "settings") return <Settings {...props} />;
  return <Compass {...props} />;
}

export default function AppNav({ displayName, photoId, incomingLikes, unreadMessages, unreadNotifications }: { displayName: string; photoId: string | null; incomingLikes: number; unreadMessages: number; unreadNotifications: number }) {
  const pathname = usePathname();
  const menuRef = useRef<HTMLDivElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [notificationBadge, setNotificationBadge] = useState(unreadNotifications);
  const nav: NavItem[] = [
    { label: "Swipe", href: "/app/swipe", icon: "swipe" },
    { label: "Discover", href: "/app/discover", icon: "discover" },
    { label: "Matches", href: "/app/matches", icon: "matches", badge: incomingLikes },
    { label: "Messages", href: "/app/messages", icon: "messages", badge: unreadMessages },
    { label: "Profile", href: "/app/profile", icon: "profile" },
  ];
  const showMobileSettings = pathname.startsWith("/app/profile") || pathname.startsWith("/app/settings");

  useEffect(() => setNotificationBadge(unreadNotifications), [unreadNotifications]);

  useEffect(() => {
    function clearNotificationBadge() { setNotificationBadge(0); }
    window.addEventListener("tunu:notifications-read", clearNotificationBadge);
    return () => window.removeEventListener("tunu:notifications-read", clearNotificationBadge);
  }, []);

  useEffect(() => {
    function closeOnOutsideClick(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) setMenuOpen(false);
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setMenuOpen(false);
    }
    document.addEventListener("mousedown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("mousedown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, []);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  async function signOut() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      const result = await authClient.signOut();
      if (result.error) {
        setSigningOut(false);
        return;
      }
      window.location.replace("/login");
    } catch {
      setSigningOut(false);
    }
  }

  return (
    <>
      <nav className={styles.primaryNav} aria-label="TUNU app navigation">
        {nav.map((item) => {
          const active = pathname.startsWith(item.href);
          return (
            <Link
              aria-current={active ? "page" : undefined}
              key={item.href}
              href={item.href}
              prefetch
              className={active ? styles.navLinkActive : styles.navLink}
            >
              <span className={styles.navIcon}><Icon name={item.icon} /></span>
              <span className={styles.navText}>{item.label}</span>
              {item.badge ? <span className={styles.navBadge}>{item.badge > 99 ? "99+" : item.badge}</span> : null}
            </Link>
          );
        })}
      </nav>

      <div className={styles.headerActions}>
        <Link prefetch href="/app/notifications" className={pathname.startsWith("/app/notifications") ? bellStyles.active : bellStyles.link} aria-label={notificationBadge ? `${notificationBadge} unread notifications` : "Notifications"}>
          <Bell size={20} strokeWidth={1.8} aria-hidden="true" />
          {notificationBadge ? <span className={bellStyles.badge}>{notificationBadge > 99 ? "99+" : notificationBadge}</span> : null}
        </Link>
        <Link href="/#safety" className={styles.safetyLink}>Safety</Link>

        {showMobileSettings ? <Link prefetch href="/app/settings" className={styles.settingsLink} aria-label="Settings"><Icon name="settings" /></Link> : null}

        <div
          className={`${styles.accountMenu} ${styles.accountMenuMobileVisible}`}
          ref={menuRef}
          onMouseEnter={() => setMenuOpen(true)}
          onMouseLeave={() => setMenuOpen(false)}
        >
          <button
            type="button"
            className={styles.accountTrigger}
            aria-label={`Account menu for ${displayName}`}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((value) => !value)}
          >
            <span className={styles.userAvatar}>{photoId ? <img src={`/api/photos/${photoId}`} alt="" /> : displayName.charAt(0).toUpperCase()}</span>
            <span className={styles.mobileOverflowIcon} aria-hidden="true"><MoreHorizontal size={20} strokeWidth={1.8} /></span>
          </button>

          {menuOpen ? (
            <div className={styles.accountDropdown} role="menu">
              <div className={styles.accountIdentity}>
                <span className={styles.accountAvatarLarge}>{photoId ? <img src={`/api/photos/${photoId}`} alt="" /> : displayName.charAt(0).toUpperCase()}</span>
                <div><strong>{displayName}</strong><span>TUNU account</span></div>
              </div>

              <div className={styles.accountDivider} />

              <Link prefetch href="/app/plus" role="menuitem" onClick={() => setMenuOpen(false)}>
                <Crown size={18} strokeWidth={1.8} aria-hidden="true" />
                <span>TUNU+</span>
              </Link>
              <Link prefetch href="/app/profile" role="menuitem" onClick={() => setMenuOpen(false)}>
                <UserRound size={18} strokeWidth={1.8} aria-hidden="true" />
                <span>Profile</span>
              </Link>
              <Link prefetch href="/app/settings" role="menuitem" onClick={() => setMenuOpen(false)}>
                <Settings size={18} strokeWidth={1.8} aria-hidden="true" />
                <span>Settings</span>
              </Link>

              <div className={styles.accountDivider} />

              <button type="button" role="menuitem" className={styles.accountSignOut} onClick={signOut} disabled={signingOut}>
                <LogOut size={18} strokeWidth={1.8} aria-hidden="true" />
                <span>{signingOut ? "Signing out…" : "Sign out"}</span>
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </>
  );
}
