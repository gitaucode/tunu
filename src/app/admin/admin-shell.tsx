"use client";

import {
  Activity,
  ArrowUpRight,
  BarChart3,
  CreditCard,
  MailPlus,
  MessageSquareWarning,
  Palette,
  Radio,
  SlidersHorizontal,
  Settings2,
  ShieldCheck,
  Users,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "./admin.module.css";

type AdminShellProps = {
  adminEmail: string;
  role: string;
  queueCount: number;
  children: React.ReactNode;
};

const navItems = [
  { href: "/admin", label: "Overview", icon: Activity },
  { href: "/admin/reports", label: "Reports", icon: MessageSquareWarning, badge: true },
  { href: "/admin/members", label: "Members", icon: Users },
  { href: "/admin/waitlist", label: "Waitlist", icon: MailPlus },
  { href: "/admin/actions", label: "Action log", icon: ShieldCheck },
  { href: "/admin/product-signals", label: "Analytics", icon: BarChart3 },
  { href: "/admin/payments", label: "Payments", icon: CreditCard },
  { href: "/admin/app-controls", label: "App controls", icon: Settings2 },
  { href: "/admin/product-settings", label: "Product settings", icon: SlidersHorizontal },
  { href: "/admin/branding", label: "Branding", icon: Palette },
  { href: "/admin/system", label: "System", icon: Radio },
] as const;

const pageTitles: Record<string, string> = {
  "/admin": "Overview",
  "/admin/reports": "Reports",
  "/admin/members": "Members",
  "/admin/waitlist": "Waitlist",
  "/admin/actions": "Action log",
  "/admin/product-signals": "Analytics",
  "/admin/analytics": "Analytics",
  "/admin/payments": "Payments",
  "/admin/app-controls": "App controls",
  "/admin/product-settings": "Product settings",
  "/admin/branding": "Branding",
  "/admin/system": "System",
};

function isActive(pathname: string, href: string) {
  if (href === "/admin") return pathname === "/admin" || pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AdminShell({ adminEmail, role, queueCount, children }: AdminShellProps) {
  const pathname = usePathname();
  const title = pageTitles[pathname] || (pathname.startsWith("/admin/members/") ? "Member details" : "Admin");

  return (
    <main className={styles.adminShell}>
      <aside className={styles.sidebar}>
        <div className={styles.brand}>
          <img src="/pwa/tunu-mark.svg?v=2" alt="" width={34} height={34} />
          <div>
            <strong>TUNU</strong>
            <span>Admin</span>
          </div>
        </div>

        <nav className={styles.nav} aria-label="Admin navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={isActive(pathname, item.href) ? styles.navActive : undefined}
              >
                <Icon size={16} />
                {item.label}
                {"badge" in item && item.badge ? <span>{queueCount}</span> : null}
              </Link>
            );
          })}
        </nav>

        <div className={styles.sidebarFooter}>
          <div className={styles.adminIdentity}>
            <span className={styles.avatar}>{adminEmail.slice(0, 1).toUpperCase()}</span>
            <div>
              <strong>{adminEmail}</strong>
              <span>{role}</span>
            </div>
          </div>
          <a href="https://jointunu.com" className={styles.sidebarLink}>
            Open TUNU <ArrowUpRight size={14} />
          </a>
        </div>
      </aside>

      <div className={styles.workspace}>
        <header className={styles.topbar}>
          <div>
            <span className={styles.breadcrumb}>TUNU / Admin</span>
            <h1>{title}</h1>
          </div>
          <div className={styles.topbarMeta}>
            <span className={styles.rolePill}>{role}</span>
            <a href="https://jointunu.com" className={styles.secondaryButton}>
              Open TUNU <ArrowUpRight size={14} />
            </a>
          </div>
        </header>

        {children}
      </div>
    </main>
  );
}
