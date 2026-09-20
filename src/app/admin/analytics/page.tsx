import Link from "next/link";
import {
  Activity,
  BarChart3,
  Heart,
  MessageCircle,
  Sparkles,
  UserCheck,
  UserPlus,
  Users,
} from "lucide-react";
import { analyticsRange, getAdminAnalytics, type BreakdownRow } from "@/lib/admin-analytics";
import { getAdminRequestContext } from "../admin-context";
import adminStyles from "../admin.module.css";
import styles from "./analytics.module.css";

const INTENTION_LABELS: Record<string, string> = {
  long_term: "Long-term relationship",
  long_open_short: "Long-term, open to short",
  dating: "Dating, seeing where it goes",
  short_open_long: "Short-term, open to long",
  casual: "Something casual",
  friendship: "Friendship first",
  figuring_out: "Still figuring it out",
};

function number(value: number) {
  return new Intl.NumberFormat("en").format(Math.round(value));
}

function decimal(value: number) {
  return new Intl.NumberFormat("en", { maximumFractionDigits: 1 }).format(value);
}

function percent(value: number) {
  return `${decimal(value)}%`;
}

function shortDay(day: string) {
  return new Intl.DateTimeFormat("en", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));
}

function Breakdown({
  rows,
  empty,
  labels,
}: {
  rows: BreakdownRow[];
  empty: string;
  labels?: Record<string, string>;
}) {
  const max = Math.max(1, ...rows.map((row) => row.count));

  if (!rows.length) return <div className={styles.empty}>{empty}</div>;

  return (
    <div className={styles.breakdown}>
      {rows.map((row) => (
        <div className={styles.breakdownRow} key={row.label}>
          <div>
            <strong>{labels?.[row.label] || row.label}</strong>
            <span>{number(row.count)}</span>
          </div>
          <div className={styles.track}><span style={{ width: `${Math.max(4, (row.count / max) * 100)}%` }} /></div>
        </div>
      ))}
    </div>
  );
}

export default async function AdminAnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string | string[] }>;
}) {
  const { env, access } = await getAdminRequestContext();
  if (!access.ok) return null;

  const params = await searchParams;
  const range = analyticsRange(params.range);
  const data = await getAdminAnalytics(env, range);
  const totalDiscoveryDecisions = data.likes + data.passes;
  const likeShare = totalDiscoveryDecisions ? (data.likes / totalDiscoveryDecisions) * 100 : 0;
  const matchRate = data.likes ? (data.matches / data.likes) * 100 : 0;
  const maxDaily = Math.max(1, ...data.daily.flatMap((point) => [point.signups, point.onboardings, point.activeMembers]));
  const periodStart = new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })
    .format(new Date(data.since * 1000));
  const periodEnd = new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })
    .format(new Date(data.now * 1000));

  return (
    <div className={adminStyles.content}>
      <div className={styles.stack}>
      <section className={styles.intro}>
        <div>
          <span>ANALYTICS</span>
          <h2>See how TUNU is growing and where members are engaging.</h2>
          <p>Operational counts only. Message bodies, private photos and exact member coordinates are not read for this dashboard.</p>
        </div>
        <div className={styles.rangeTabs} aria-label="Analytics date range">
          {[7, 30, 90].map((days) => (
            <Link key={days} href={`/admin/analytics?range=${days}`} className={range === days ? styles.rangeActive : undefined}>
              {days}D
            </Link>
          ))}
        </div>
      </section>

      <div className={styles.periodRow}>
        <span>{periodStart} to {periodEnd} · UTC</span>
        <small>Profile mix and Free/TUNU+ cards are current snapshots. Activity cards follow the selected range.</small>
      </div>

      <section className={styles.kpiGrid}>
        <article><span className={styles.icon}><UserPlus size={17} /></span><div><small>Signups</small><strong>{number(data.signups)}</strong><em>new accounts</em></div></article>
        <article><span className={styles.icon}><UserCheck size={17} /></span><div><small>Onboarding completed</small><strong>{number(data.onboardings)}</strong><em>{percent(data.signupCompletionRate)} of signup cohort complete now</em></div></article>
        <article><span className={styles.icon}><Activity size={17} /></span><div><small>Engaged members</small><strong>{number(data.activeMembers)}</strong><em>{decimal(data.averageDailyActive)} avg daily engaged</em></div></article>
        <article><span className={styles.icon}><Users size={17} /></span><div><small>Weekly active</small><strong>{number(data.weeklyActive)}</strong><em>engaged in the last 7 days</em></div></article>
      </section>

      <section className={styles.panel}>
        <header>
          <div><span>GROWTH & ACTIVITY</span><h3>Daily movement</h3></div>
          <div className={styles.legend}>
            <span><i className={styles.signupDot} />Signups</span>
            <span><i className={styles.onboardingDot} />Onboarding</span>
            <span><i className={styles.activeDot} />Engaged</span>
          </div>
        </header>
        <div className={styles.chartScroll}>
          <div className={styles.chart} style={{ minWidth: range === 90 ? 980 : range === 30 ? 640 : 420 }}>
            {data.daily.map((point, index) => (
              <div className={styles.day} key={point.day}>
                <div className={styles.bars} title={`${shortDay(point.day)} · ${point.signups} signups · ${point.onboardings} onboarded · ${point.activeMembers} engaged`}>
                  <span className={styles.signupBar} style={{ height: `${Math.max(point.signups ? 5 : 0, (point.signups / maxDaily) * 100)}%` }} />
                  <span className={styles.onboardingBar} style={{ height: `${Math.max(point.onboardings ? 5 : 0, (point.onboardings / maxDaily) * 100)}%` }} />
                  <span className={styles.activeBar} style={{ height: `${Math.max(point.activeMembers ? 5 : 0, (point.activeMembers / maxDaily) * 100)}%` }} />
                </div>
                {(range === 7 || index === 0 || index === data.daily.length - 1 || index % (range === 30 ? 5 : 15) === 0) ? <small>{shortDay(point.day)}</small> : <small>&nbsp;</small>}
              </div>
            ))}
          </div>
        </div>
      </section>

      <div className={styles.twoCol}>
        <section className={styles.panel}>
          <header><div><span>DISCOVERY</span><h3>Member actions</h3></div></header>
          <div className={styles.actionGrid}>
            <article><Heart size={16} /><span>Likes</span><strong>{number(data.likes)}</strong><small>{percent(likeShare)} of recorded discovery decisions</small></article>
            <article><BarChart3 size={16} /><span>Legacy passes</span><strong>{number(data.passes)}</strong><small>swipe-era pass records in this range</small></article>
            <article><Sparkles size={16} /><span>Matches</span><strong>{number(data.matches)}</strong><small>{percent(matchRate)} matches per like</small></article>
            <article><MessageCircle size={16} /><span>Introductions</span><strong>{number(data.introductions)}</strong><small>pre-match messages</small></article>
            <article className={styles.actionWide}><MessageCircle size={16} /><span>Messages sent</span><strong>{number(data.messages)}</strong><small>message count only, content is not read</small></article>
          </div>
        </section>

        <section className={styles.panel}>
          <header><div><span>MEMBERSHIP</span><h3>Free vs TUNU+</h3></div><small>Current active-member snapshot</small></header>
          <div className={styles.membership}>
            <div className={styles.membershipTotal}>
              <span>Active members</span>
              <strong>{number(data.currentActiveMembers)}</strong>
            </div>
            <div className={styles.membershipBar}>
              <span style={{ width: `${data.currentActiveMembers ? (data.freeMembers / data.currentActiveMembers) * 100 : 0}%` }} />
              <i style={{ width: `${data.currentActiveMembers ? (data.plusMembers / data.currentActiveMembers) * 100 : 0}%` }} />
            </div>
            <div className={styles.membershipSplit}>
              <div><span>Free</span><strong>{number(data.freeMembers)}</strong><small>{data.currentActiveMembers ? percent((data.freeMembers / data.currentActiveMembers) * 100) : "0%"} of active</small></div>
              <div><span>TUNU+</span><strong>{number(data.plusMembers)}</strong><small>{data.currentActiveMembers ? percent((data.plusMembers / data.currentActiveMembers) * 100) : "0%"} of active</small></div>
            </div>
          </div>
        </section>
      </div>

      <div className={styles.threeCol}>
        <section className={styles.panel}>
          <header><div><span>PROFILE MIX</span><h3>Top interests</h3></div><small>Current active profiles</small></header>
          <Breakdown rows={data.interests} empty="No interests selected yet." />
        </section>
        <section className={styles.panel}>
          <header><div><span>PROFILE MIX</span><h3>Dating intentions</h3></div><small>Current active profiles</small></header>
          <Breakdown rows={data.intentions} labels={INTENTION_LABELS} empty="No dating intentions yet." />
        </section>
        <section className={styles.panel}>
          <header><div><span>PROFILE MIX</span><h3>Top locations</h3></div><small>City-level only</small></header>
          <Breakdown rows={data.locations} empty="No location data yet." />
        </section>
      </div>

      <section className={styles.note}>
        <strong>How “active” is measured</strong>
        <span>An engaged member is someone who liked, recorded a legacy pass, sent an introduction, sent a message, or interacted with a beta profile. This is product engagement, not a login/session metric.</span>
      </section>
      </div>
    </div>
  );
}
