import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CheckCircle2, CircleAlert, ShieldCheck, Sparkles, UserRound } from "lucide-react";
import { canManageAccountStatus } from "@/lib/admin";
import { TunuPlusAction, UserStatusAction } from "../../moderation-actions";
import { getAdminRequestContext } from "../../admin-context";
import adminStyles from "../../admin.module.css";
import styles from "../member-management.module.css";

function label(value: string) {
  return value.replaceAll("_", " ");
}

function date(timestamp: number | null) {
  if (!timestamp) return "Not available";
  return new Intl.DateTimeFormat("en", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(timestamp * 1000));
}

function badgeClass(status: string) {
  if (status === "banned" || status === "suspended") return `${adminStyles.badge} ${adminStyles.badgeDanger}`;
  if (status === "under_review" || status === "paused") return `${adminStyles.badge} ${adminStyles.badgeWarning}`;
  if (status === "active") return `${adminStyles.badge} ${adminStyles.badgeSuccess}`;
  return `${adminStyles.badge} ${adminStyles.badgeNeutral}`;
}

export default async function AdminMemberDetailPage({
  params,
}: {
  params: Promise<{ userId: string }>;
}) {
  const { env, access } = await getAdminRequestContext();
  if (!access.ok) return null;

  const { userId } = await params;
  const now = Math.floor(Date.now() / 1000);

  const [
    member,
    interests,
    reports,
    actions,
    activity,
  ] = await Promise.all([
    env.DB.prepare(`
      SELECT
        u.id,
        u.email,
        u.status,
        u.created_at,
        u.updated_at,
        p.display_name,
        p.city,
        p.country_code,
        p.bio,
        p.dating_intention,
        p.profile_completed_at,
        p.is_discoverable,
        p.show_distance,
        COALESCE((SELECT COUNT(*) FROM profile_photos pp WHERE pp.user_id = u.id), 0) AS photo_count,
        COALESCE((SELECT COUNT(*) FROM profile_interests pi WHERE pi.user_id = u.id), 0) AS interest_count,
        COALESCE((SELECT COUNT(*) FROM profile_prompts pr WHERE pr.user_id = u.id), 0) AS prompt_count,
        COALESCE((SELECT COUNT(*) FROM reports r WHERE r.reported_user_id = u.id), 0) AS report_count,
        COALESCE((SELECT COUNT(*) FROM blocks b WHERE b.blocked_id = u.id), 0) AS blocked_by_count,
        COALESCE((SELECT COUNT(*) FROM blocks b WHERE b.blocker_id = u.id), 0) AS blocks_made,
        COALESCE((SELECT allow_introductions FROM user_settings us WHERE us.user_id = u.id), 0) AS allow_introductions,
        tpe.plus_until,
        tpe.last_source
      FROM users u
      LEFT JOIN profiles p ON p.user_id = u.id
      LEFT JOIN tunu_plus_entitlements tpe ON tpe.user_id = u.id
      WHERE u.id = ? AND u.status <> 'deleted'
      LIMIT 1
    `).bind(userId).first<{
      id: string;
      email: string;
      status: string;
      created_at: number;
      updated_at: number;
      display_name: string | null;
      city: string | null;
      country_code: string | null;
      bio: string | null;
      dating_intention: string | null;
      profile_completed_at: number | null;
      is_discoverable: number | null;
      show_distance: number | null;
      photo_count: number;
      interest_count: number;
      prompt_count: number;
      report_count: number;
      blocked_by_count: number;
      blocks_made: number;
      allow_introductions: number;
      plus_until: number | null;
      last_source: string | null;
    }>(),

    env.DB.prepare(`
      SELECT i.label
      FROM profile_interests pi
      JOIN interests i ON i.id = pi.interest_id
      WHERE pi.user_id = ?
      ORDER BY i.label
    `).bind(userId).all<{ label: string }>(),

    env.DB.prepare(`
      SELECT id, category, status, details, created_at
      FROM reports
      WHERE reported_user_id = ?
      ORDER BY created_at DESC
      LIMIT 10
    `).bind(userId).all<{
      id: string;
      category: string;
      status: string;
      details: string | null;
      created_at: number;
    }>(),

    env.DB.prepare(`
      SELECT action, notes, metadata_json, actor_email, created_at
      FROM moderation_actions
      WHERE target_user_id = ?
      ORDER BY created_at DESC
      LIMIT 12
    `).bind(userId).all<{
      action: string;
      notes: string | null;
      metadata_json: string;
      actor_email: string | null;
      created_at: number;
    }>(),

    env.DB.prepare(`
      SELECT
        (SELECT COUNT(*) FROM likes WHERE sender_id = ?) AS likes_sent,
        (SELECT COUNT(*) FROM passes WHERE sender_id = ?) AS passes_sent,
        (SELECT COUNT(*) FROM introductions WHERE sender_id = ?) AS introductions_sent,
        (SELECT COUNT(*) FROM messages WHERE sender_id = ? AND deleted_at IS NULL) AS messages_sent,
        (SELECT COUNT(*) FROM matches WHERE user_a_id = ? OR user_b_id = ?) AS matches_count
    `).bind(userId, userId, userId, userId, userId, userId).first<{
      likes_sent: number;
      passes_sent: number;
      introductions_sent: number;
      messages_sent: number;
      matches_count: number;
    }>(),
  ]);

  if (!member) notFound();

  const completionChecks = [
    Boolean(member.display_name?.trim()),
    Boolean(member.city?.trim()),
    Boolean(member.bio && member.bio.trim().length >= 20),
    Boolean(member.dating_intention),
    Number(member.interest_count) >= 3,
    Number(member.photo_count) >= 1,
  ];
  const completion = Math.round((completionChecks.filter(Boolean).length / completionChecks.length) * 100);
  const plusActive = Boolean(member.plus_until && member.plus_until > now);
  const canManage = canManageAccountStatus(access.identity.role);

  return (
    <div className={adminStyles.content}>
      <div className={styles.detailStack}>
        <Link href="/admin/members" className={styles.backLink}><ArrowLeft size={14} /> Back to members</Link>

        <section className={styles.detailHero}>
          <div className={styles.detailIdentity}>
            <span className={styles.detailAvatar}>{(member.display_name || member.email).slice(0, 1).toUpperCase()}</span>
            <div>
              <span>MEMBER RECORD</span>
              <h2>{member.display_name || "Unnamed member"}</h2>
              <p>{member.email}</p>
            </div>
          </div>
          <div className={styles.heroBadges}>
            <span className={badgeClass(member.status)}>{label(member.status)}</span>
            <span className={plusActive ? styles.plusActive : styles.freePlan}>{plusActive ? "TUNU+" : "Free"}</span>
          </div>
        </section>

        <div className={styles.detailGrid}>
          <section className={styles.detailPanel}>
            <header><div><span>PROFILE</span><h3>Profile completeness</h3></div><strong>{completion}%</strong></header>
            <div className={styles.completionTrack}><span style={{ width: `${completion}%` }} /></div>
            <div className={styles.factGrid}>
              <div><span>Location</span><strong>{[member.city, member.country_code].filter(Boolean).join(", ") || "Not set"}</strong></div>
              <div><span>Dating intention</span><strong>{member.dating_intention ? label(member.dating_intention) : "Not set"}</strong></div>
              <div><span>Photos</span><strong>{Number(member.photo_count)}</strong></div>
              <div><span>Interests</span><strong>{Number(member.interest_count)}</strong></div>
              <div><span>Prompt answers</span><strong>{Number(member.prompt_count)}</strong></div>
              <div><span>Onboarding</span><strong>{member.profile_completed_at ? date(member.profile_completed_at) : "Incomplete"}</strong></div>
            </div>
            {interests.results.length ? <div className={styles.interestList}>{interests.results.map((item) => <span key={item.label}>{item.label}</span>)}</div> : null}
            {member.bio ? <div className={styles.bioBox}><span>BIO</span><p>{member.bio}</p></div> : null}
          </section>

          <section className={styles.detailPanel}>
            <header><div><span>ACCOUNT</span><h3>Account state</h3></div><UserRound size={18} /></header>
            <div className={styles.factGrid}>
              <div><span>Joined</span><strong>{date(member.created_at)}</strong></div>
              <div><span>Last account update</span><strong>{date(member.updated_at)}</strong></div>
              <div><span>Discoverable</span><strong>{member.is_discoverable ? "Yes" : "No"}</strong></div>
              <div><span>Distance visible</span><strong>{member.show_distance ? "Yes" : "No"}</strong></div>
              <div><span>Introductions</span><strong>{member.allow_introductions ? "Allowed" : "Matches only"}</strong></div>
              <div><span>TUNU+ source</span><strong>{plusActive ? label(member.last_source || "unknown") : "None"}</strong></div>
            </div>
            <div className={styles.adminActionSection}>
              <span>ACCOUNT STATUS</span>
              <UserStatusAction userId={member.id} currentStatus={member.status} canManage={canManage} />
            </div>
          </section>
        </div>

        <div className={styles.detailGrid}>
          <section className={styles.detailPanel}>
            <header><div><span>TUNU+</span><h3>Entitlement management</h3></div><Sparkles size={18} /></header>
            <TunuPlusAction userId={member.id} active={plusActive} plusUntil={member.plus_until} canManage={canManage} />
          </section>

          <section className={styles.detailPanel}>
            <header><div><span>ACTIVITY</span><h3>Lifetime product activity</h3></div></header>
            <div className={styles.activityGrid}>
              <div><strong>{Number(activity?.likes_sent || 0)}</strong><span>Likes sent</span></div>
              <div><strong>{Number(activity?.passes_sent || 0)}</strong><span>Passes</span></div>
              <div><strong>{Number(activity?.matches_count || 0)}</strong><span>Matches</span></div>
              <div><strong>{Number(activity?.introductions_sent || 0)}</strong><span>Introductions</span></div>
              <div><strong>{Number(activity?.messages_sent || 0)}</strong><span>Messages</span></div>
            </div>
          </section>
        </div>

        <div className={styles.detailGrid}>
          <section className={styles.detailPanel}>
            <header>
              <div><span>SAFETY</span><h3>Reports & blocks</h3></div>
              {Number(member.report_count) || Number(member.blocked_by_count) ? <CircleAlert size={18} /> : <CheckCircle2 size={18} />}
            </header>
            <div className={styles.safetyOverview}>
              <div><strong>{Number(member.report_count)}</strong><span>Reports received</span></div>
              <div><strong>{Number(member.blocked_by_count)}</strong><span>Blocked by members</span></div>
              <div><strong>{Number(member.blocks_made)}</strong><span>Members blocked</span></div>
            </div>
            {reports.results.length ? (
              <div className={styles.reportList}>
                {reports.results.map((report) => (
                  <article key={report.id}>
                    <div><strong>{label(report.category)}</strong><span className={badgeClass(report.status)}>{label(report.status)}</span></div>
                    <p>{report.details || "No additional details supplied."}</p>
                    <small>{date(report.created_at)}</small>
                  </article>
                ))}
              </div>
            ) : <div className={styles.quietState}><ShieldCheck size={18} /><span>No reports against this member.</span></div>}
          </section>

          <section className={styles.detailPanel}>
            <header><div><span>AUDIT TRAIL</span><h3>Admin account history</h3></div></header>
            {actions.results.length ? (
              <div className={styles.auditList}>
                {actions.results.map((action, index) => (
                  <article key={`${action.created_at}-${index}`}>
                    <span className={styles.auditDot} />
                    <div>
                      <strong>{label(action.action)}</strong>
                      <p>{action.notes || "No admin note."}</p>
                      <small>{action.actor_email || "TUNU admin"} · {date(action.created_at)}</small>
                    </div>
                  </article>
                ))}
              </div>
            ) : <div className={styles.quietState}><ShieldCheck size={18} /><span>No admin actions recorded for this member.</span></div>}
          </section>
        </div>
      </div>
    </div>
  );
}
