import type { CloudflareEnv } from "@/lib/cloudflare";

export type AnalyticsRange = 7 | 30 | 90;

export type DailyAnalyticsPoint = {
  day: string;
  signups: number;
  onboardings: number;
  activeMembers: number;
};

export type BreakdownRow = {
  label: string;
  count: number;
};

export type AdminAnalyticsData = {
  rangeDays: AnalyticsRange;
  since: number;
  now: number;
  signups: number;
  onboardings: number;
  signupCohortCompleted: number;
  signupCompletionRate: number;
  activeMembers: number;
  averageDailyActive: number;
  weeklyActive: number;
  likes: number;
  passes: number;
  matches: number;
  introductions: number;
  messages: number;
  plusMembers: number;
  freeMembers: number;
  currentActiveMembers: number;
  daily: DailyAnalyticsPoint[];
  interests: BreakdownRow[];
  intentions: BreakdownRow[];
  locations: BreakdownRow[];
};

export function analyticsRange(value: string | string[] | undefined): AnalyticsRange {
  const parsed = Array.isArray(value) ? Number(value[0]) : Number(value);
  return parsed === 7 || parsed === 90 ? parsed : 30;
}

function utcDay(timestamp: number) {
  return new Date(timestamp * 1000).toISOString().slice(0, 10);
}

function daySeries(days: number, now: number) {
  const result: string[] = [];
  const today = Math.floor(now / 86400) * 86400;
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    result.push(utcDay(today - offset * 86400));
  }
  return result;
}

export async function getAdminAnalytics(env: CloudflareEnv, rangeDays: AnalyticsRange): Promise<AdminAnalyticsData> {
  const now = Math.floor(Date.now() / 1000);
  const todayStart = Math.floor(now / 86400) * 86400;
  const since = todayStart - (rangeDays - 1) * 24 * 60 * 60;
  const since7 = todayStart - 6 * 24 * 60 * 60;

  const [
    signupCount,
    onboardingCount,
    cohortCount,
    activeCount,
    weeklyActiveCount,
    swipeCounts,
    matchCount,
    introductionCount,
    messageCount,
    plusCounts,
    signupDaily,
    onboardingDaily,
    activeDaily,
    interestRows,
    intentionRows,
    locationRows,
  ] = await Promise.all([
    env.DB.prepare(`
      SELECT COUNT(*) AS count
      FROM users u
      LEFT JOIN profiles p ON p.user_id = u.id
      WHERE u.created_at >= ?
        AND COALESCE(p.is_seeded, 0) = 0
    `).bind(since).first<{ count: number }>(),

    env.DB.prepare(`
      SELECT COUNT(*) AS count
      FROM profiles p
      WHERE p.profile_completed_at >= ?
        AND p.is_seeded = 0
    `).bind(since).first<{ count: number }>(),

    env.DB.prepare(`
      SELECT
        COUNT(*) AS signups,
        SUM(CASE WHEN p.profile_completed_at IS NOT NULL THEN 1 ELSE 0 END) AS completed
      FROM users u
      LEFT JOIN profiles p ON p.user_id = u.id
      WHERE u.created_at >= ?
        AND COALESCE(p.is_seeded, 0) = 0
    `).bind(since).first<{ signups: number; completed: number }>(),

    env.DB.prepare(`
      WITH activity AS (
        SELECT sender_id AS user_id, created_at FROM likes WHERE created_at >= ?
        UNION ALL
        SELECT sender_id AS user_id, created_at FROM passes WHERE created_at >= ?
        UNION ALL
        SELECT sender_id AS user_id, created_at FROM introductions WHERE created_at >= ?
        UNION ALL
        SELECT sender_id AS user_id, created_at FROM messages WHERE created_at >= ?
        UNION ALL
        SELECT viewer_user_id AS user_id, created_at FROM seeded_profile_actions WHERE created_at >= ?
      )
      SELECT COUNT(DISTINCT user_id) AS count FROM activity
    `).bind(since, since, since, since, since).first<{ count: number }>(),

    env.DB.prepare(`
      WITH activity AS (
        SELECT sender_id AS user_id, created_at FROM likes WHERE created_at >= ?
        UNION ALL
        SELECT sender_id AS user_id, created_at FROM passes WHERE created_at >= ?
        UNION ALL
        SELECT sender_id AS user_id, created_at FROM introductions WHERE created_at >= ?
        UNION ALL
        SELECT sender_id AS user_id, created_at FROM messages WHERE created_at >= ?
        UNION ALL
        SELECT viewer_user_id AS user_id, created_at FROM seeded_profile_actions WHERE created_at >= ?
      )
      SELECT COUNT(DISTINCT user_id) AS count FROM activity
    `).bind(since7, since7, since7, since7, since7).first<{ count: number }>(),

    env.DB.prepare(`
      SELECT
        (SELECT COUNT(*) FROM likes WHERE created_at >= ?)
          + (SELECT COUNT(*) FROM seeded_profile_actions WHERE created_at >= ? AND action = 'interest') AS likes,
        (SELECT COUNT(*) FROM passes WHERE created_at >= ?)
          + (SELECT COUNT(*) FROM seeded_profile_actions WHERE created_at >= ? AND action = 'pass') AS passes
    `).bind(since, since, since, since).first<{ likes: number; passes: number }>(),

    env.DB.prepare("SELECT COUNT(*) AS count FROM matches WHERE created_at >= ?")
      .bind(since).first<{ count: number }>(),

    env.DB.prepare("SELECT COUNT(*) AS count FROM introductions WHERE created_at >= ?")
      .bind(since).first<{ count: number }>(),

    env.DB.prepare("SELECT COUNT(*) AS count FROM messages WHERE created_at >= ?")
      .bind(since).first<{ count: number }>(),

    env.DB.prepare(`
      SELECT
        SUM(CASE WHEN tpe.plus_until > ? THEN 1 ELSE 0 END) AS plus_members,
        COUNT(*) AS active_members
      FROM users u
      LEFT JOIN profiles p ON p.user_id = u.id
      LEFT JOIN tunu_plus_entitlements tpe ON tpe.user_id = u.id
      WHERE u.status = 'active'
        AND COALESCE(p.is_seeded, 0) = 0
    `).bind(now).first<{ plus_members: number; active_members: number }>(),

    env.DB.prepare(`
      SELECT date(u.created_at, 'unixepoch') AS day, COUNT(*) AS count
      FROM users u
      LEFT JOIN profiles p ON p.user_id = u.id
      WHERE u.created_at >= ?
        AND COALESCE(p.is_seeded, 0) = 0
      GROUP BY day
      ORDER BY day
    `).bind(since).all<{ day: string; count: number }>(),

    env.DB.prepare(`
      SELECT date(profile_completed_at, 'unixepoch') AS day, COUNT(*) AS count
      FROM profiles
      WHERE profile_completed_at >= ?
        AND is_seeded = 0
      GROUP BY day
      ORDER BY day
    `).bind(since).all<{ day: string; count: number }>(),

    env.DB.prepare(`
      WITH activity AS (
        SELECT sender_id AS user_id, created_at FROM likes WHERE created_at >= ?
        UNION ALL
        SELECT sender_id AS user_id, created_at FROM passes WHERE created_at >= ?
        UNION ALL
        SELECT sender_id AS user_id, created_at FROM introductions WHERE created_at >= ?
        UNION ALL
        SELECT sender_id AS user_id, created_at FROM messages WHERE created_at >= ?
        UNION ALL
        SELECT viewer_user_id AS user_id, created_at FROM seeded_profile_actions WHERE created_at >= ?
      )
      SELECT date(created_at, 'unixepoch') AS day, COUNT(DISTINCT user_id) AS count
      FROM activity
      GROUP BY day
      ORDER BY day
    `).bind(since, since, since, since, since).all<{ day: string; count: number }>(),

    env.DB.prepare(`
      SELECT i.label, COUNT(*) AS count
      FROM profile_interests pi
      JOIN interests i ON i.id = pi.interest_id
      JOIN profiles p ON p.user_id = pi.user_id
      JOIN users u ON u.id = pi.user_id
      WHERE p.profile_completed_at IS NOT NULL
        AND p.is_seeded = 0
        AND u.status = 'active'
      GROUP BY i.id, i.label
      ORDER BY count DESC, i.label
      LIMIT 10
    `).all<{ label: string; count: number }>(),

    env.DB.prepare(`
      SELECT p.dating_intention AS label, COUNT(*) AS count
      FROM profiles p
      JOIN users u ON u.id = p.user_id
      WHERE p.profile_completed_at IS NOT NULL
        AND p.is_seeded = 0
        AND u.status = 'active'
        AND p.dating_intention IS NOT NULL
        AND p.dating_intention <> ''
      GROUP BY p.dating_intention
      ORDER BY count DESC, p.dating_intention
      LIMIT 10
    `).all<{ label: string; count: number }>(),

    env.DB.prepare(`
      SELECT
        CASE
          WHEN p.city IS NOT NULL AND trim(p.city) <> '' THEN trim(p.city)
          WHEN p.country_code IS NOT NULL AND trim(p.country_code) <> '' THEN p.country_code
          ELSE 'Unknown'
        END AS label,
        COUNT(*) AS count
      FROM profiles p
      JOIN users u ON u.id = p.user_id
      WHERE p.profile_completed_at IS NOT NULL
        AND p.is_seeded = 0
        AND u.status = 'active'
      GROUP BY label
      ORDER BY count DESC, label
      LIMIT 10
    `).all<{ label: string; count: number }>(),
  ]);

  const signupMap = new Map(signupDaily.results.map((row) => [row.day, Number(row.count)]));
  const onboardingMap = new Map(onboardingDaily.results.map((row) => [row.day, Number(row.count)]));
  const activeMap = new Map(activeDaily.results.map((row) => [row.day, Number(row.count)]));

  const daily = daySeries(rangeDays, now).map((day) => ({
    day,
    signups: signupMap.get(day) || 0,
    onboardings: onboardingMap.get(day) || 0,
    activeMembers: activeMap.get(day) || 0,
  }));

  const signups = Number(signupCount?.count || 0);
  const onboardings = Number(onboardingCount?.count || 0);
  const signupCohortCompleted = Number(cohortCount?.completed || 0);
  const cohortSignups = Number(cohortCount?.signups || 0);
  const plusMembers = Number(plusCounts?.plus_members || 0);
  const currentActiveMembers = Number(plusCounts?.active_members || 0);
  const dailyActiveTotal = daily.reduce((sum, point) => sum + point.activeMembers, 0);

  return {
    rangeDays,
    since,
    now,
    signups,
    onboardings,
    signupCohortCompleted,
    signupCompletionRate: cohortSignups ? (signupCohortCompleted / cohortSignups) * 100 : 0,
    activeMembers: Number(activeCount?.count || 0),
    averageDailyActive: rangeDays ? dailyActiveTotal / rangeDays : 0,
    weeklyActive: Number(weeklyActiveCount?.count || 0),
    likes: Number(swipeCounts?.likes || 0),
    passes: Number(swipeCounts?.passes || 0),
    matches: Number(matchCount?.count || 0),
    introductions: Number(introductionCount?.count || 0),
    messages: Number(messageCount?.count || 0),
    plusMembers,
    freeMembers: Math.max(0, currentActiveMembers - plusMembers),
    currentActiveMembers,
    daily,
    interests: interestRows.results.map((row) => ({ label: row.label, count: Number(row.count) })),
    intentions: intentionRows.results.map((row) => ({ label: row.label, count: Number(row.count) })),
    locations: locationRows.results.map((row) => ({ label: row.label, count: Number(row.count) })),
  };
}
