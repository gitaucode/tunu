import Link from "next/link";
import { Search, Users } from "lucide-react";
import { canManageAccountStatus } from "@/lib/admin";
import { UserStatusAction } from "../moderation-actions";
import { getAdminRequestContext } from "../admin-context";
import adminStyles from "../admin.module.css";
import styles from "./member-management.module.css";

function label(value: string) {
  return value.replaceAll("_", " ");
}

function badgeClass(status: string) {
  if (status === "banned" || status === "suspended") return `${adminStyles.badge} ${adminStyles.badgeDanger}`;
  if (status === "under_review" || status === "paused") return `${adminStyles.badge} ${adminStyles.badgeWarning}`;
  if (status === "active") return `${adminStyles.badge} ${adminStyles.badgeSuccess}`;
  return `${adminStyles.badge} ${adminStyles.badgeNeutral}`;
}

function date(timestamp: number) {
  return new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric" })
    .format(new Date(timestamp * 1000));
}

export default async function AdminMembersPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string | string[];
    status?: string | string[];
    plus?: string | string[];
    location?: string | string[];
  }>;
}) {
  const { env, access } = await getAdminRequestContext();
  if (!access.ok) return null;

  const params = await searchParams;
  const q = String(Array.isArray(params.q) ? params.q[0] || "" : params.q || "").trim();
  const status = String(Array.isArray(params.status) ? params.status[0] || "" : params.status || "").trim();
  const plus = String(Array.isArray(params.plus) ? params.plus[0] || "" : params.plus || "").trim();
  const location = String(Array.isArray(params.location) ? params.location[0] || "" : params.location || "").trim();
  const now = Math.floor(Date.now() / 1000);

  const where = ["u.status <> 'deleted'", "COALESCE(p.is_seeded, 0) = 0"];
  const bindings: Array<string | number> = [];

  if (q) {
    const term = `%${q.toLowerCase()}%`;
    where.push("(lower(u.email) LIKE ? OR lower(COALESCE(p.display_name,'')) LIKE ?)");
    bindings.push(term, term);
  }
  if (status && ["active", "paused", "under_review", "suspended", "banned"].includes(status)) {
    where.push("u.status = ?");
    bindings.push(status);
  }
  if (plus === "active") {
    where.push("COALESCE(tpe.plus_until, 0) > ?");
    bindings.push(now);
  } else if (plus === "free") {
    where.push("COALESCE(tpe.plus_until, 0) <= ?");
    bindings.push(now);
  }
  if (location) {
    const term = `%${location.toLowerCase()}%`;
    where.push("(lower(COALESCE(p.city,'')) LIKE ? OR lower(COALESCE(p.country_code,'')) LIKE ?)");
    bindings.push(term, term);
  }

  const memberQuery = env.DB.prepare(`
    SELECT
      u.id,
      u.email,
      u.status,
      u.created_at,
      p.display_name,
      p.city,
      p.country_code,
      p.profile_completed_at,
      COALESCE(tpe.plus_until, 0) AS plus_until,
      COUNT(DISTINCT r.id) AS report_count,
      COUNT(DISTINCT b.blocker_id) AS blocked_by_count,
      COUNT(DISTINCT pp.id) AS photo_count,
      COUNT(DISTINCT pi.interest_id) AS interest_count
    FROM users u
    LEFT JOIN profiles p ON p.user_id = u.id
    LEFT JOIN tunu_plus_entitlements tpe ON tpe.user_id = u.id
    LEFT JOIN reports r ON r.reported_user_id = u.id
    LEFT JOIN blocks b ON b.blocked_id = u.id
    LEFT JOIN profile_photos pp ON pp.user_id = u.id
    LEFT JOIN profile_interests pi ON pi.user_id = u.id
    WHERE ${where.join(" AND ")}
    GROUP BY
      u.id, u.email, u.status, u.created_at,
      p.display_name, p.city, p.country_code, p.profile_completed_at, tpe.plus_until
    ORDER BY
      CASE WHEN u.status <> 'active' THEN 0 ELSE 1 END,
      report_count DESC,
      blocked_by_count DESC,
      u.created_at DESC
    LIMIT 100
  `);
  const memberStatement = bindings.length ? memberQuery.bind(...bindings) : memberQuery;
  const members = await memberStatement.all<{
    id: string;
    email: string;
    status: string;
    created_at: number;
    display_name: string | null;
    city: string | null;
    country_code: string | null;
    profile_completed_at: number | null;
    plus_until: number;
    report_count: number;
    blocked_by_count: number;
    photo_count: number;
    interest_count: number;
  }>();

  const activeFilters = Boolean(q || status || plus || location);

  return (
    <div className={adminStyles.content}>
      <div className={styles.stack}>
        <section className={styles.intro}>
          <div>
            <span>MEMBER MANAGEMENT</span>
            <h2>Search, review and manage TUNU members.</h2>
            <p>Use filters to find accounts, then open a member record for profile completeness, safety history, TUNU+ access and account actions.</p>
          </div>
          <b>{members.results.length} shown</b>
        </section>

        <form className={styles.filters} method="get">
          <label className={styles.searchField}>
            <Search size={15} aria-hidden="true" />
            <input name="q" defaultValue={q} placeholder="Search name or email" />
          </label>
          <input name="location" defaultValue={location} placeholder="City or country code" />
          <select name="status" defaultValue={status}>
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="paused">Paused</option>
            <option value="under_review">Under review</option>
            <option value="suspended">Suspended</option>
            <option value="banned">Banned</option>
          </select>
          <select name="plus" defaultValue={plus}>
            <option value="">All plans</option>
            <option value="active">TUNU+</option>
            <option value="free">Free</option>
          </select>
          <button type="submit">Apply filters</button>
          {activeFilters ? <Link href="/admin/members">Clear</Link> : null}
        </form>

        <section className={styles.memberPanel}>
          <div className={styles.tableHeader}>
            <span>Member</span>
            <span>Profile</span>
            <span>Plan</span>
            <span>Safety</span>
            <span>Status</span>
            <span>Actions</span>
          </div>

          {members.results.length ? (
            <div className={styles.memberList}>
              {members.results.map((user) => {
                const plusActive = Number(user.plus_until || 0) > now;
                const locationText = [user.city, user.country_code].filter(Boolean).join(", ") || "Location not set";
                const profileReady = Boolean(user.profile_completed_at);
                return (
                  <article className={styles.memberRow} key={user.id}>
                    <div className={styles.identity}>
                      <span className={styles.avatar}>{(user.display_name || user.email).slice(0, 1).toUpperCase()}</span>
                      <span>
                        <strong>{user.display_name || "Unnamed member"}</strong>
                        <small>{user.email}</small>
                        <em>Joined {date(user.created_at)}</em>
                      </span>
                    </div>

                    <div className={styles.profileSummary}>
                      <strong>{locationText}</strong>
                      <small>{profileReady ? "Onboarding complete" : "Profile incomplete"}</small>
                      <span>{Number(user.photo_count)} photos · {Number(user.interest_count)} interests</span>
                    </div>

                    <div className={styles.plan}>
                      <span className={plusActive ? styles.plusActive : styles.freePlan}>{plusActive ? "TUNU+" : "Free"}</span>
                      <small>{plusActive ? `Until ${date(Number(user.plus_until))}` : "No active entitlement"}</small>
                    </div>

                    <div className={styles.safetySignals}>
                      <span><strong>{Number(user.report_count)}</strong><small>reports</small></span>
                      <span><strong>{Number(user.blocked_by_count)}</strong><small>blocks</small></span>
                    </div>

                    <span className={badgeClass(user.status)}>{label(user.status)}</span>

                    <div className={styles.rowActions}>
                      <Link href={`/admin/members/${encodeURIComponent(user.id)}`}>View member</Link>
                      <UserStatusAction
                        userId={user.id}
                        currentStatus={user.status}
                        canManage={canManageAccountStatus(access.identity.role)}
                        compact
                      />
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className={styles.empty}>
              <Users size={25} />
              <strong>No members match these filters</strong>
              <span>Try clearing one or more filters.</span>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
