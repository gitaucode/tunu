import { canAccessConnection } from "@/lib/services/connections";
import { z } from "zod";
import type { CloudflareEnv } from "@/lib/cloudflare";
import { getDiscoveryPool, countryName } from "@/lib/services/discovery";
import { canSeeOriginalPhoto, type PhotoVisibility } from "@/lib/services/photo-access";
import { PROFILE_PROMPT_LABELS } from "@/lib/profile-prompts";
import { DATING_INTENTION_OPTIONS, labelFor, zodiacDisplay } from "@/lib/profile-attributes";

export const memberIdSchema = z.string().min(1).max(128).regex(/^[a-zA-Z0-9_-]+$/);
const cursorSchema = z.object({ v: z.literal(1), viewer: memberIdSchema, after: memberIdSchema }).strict();
export class MeetError extends Error {
  constructor(public code: string, message: string, public status: number) { super(message); }
}
export function decodeMeetCursor(cursor: string | null, viewer: string) {
  if (!cursor) return null;
  try {
    if (cursor.length > 512 || !/^[A-Za-z0-9_-]+$/.test(cursor)) throw new Error();
    const parsed = cursorSchema.parse(JSON.parse(atob(cursor.replaceAll("-", "+").replaceAll("_", "/"))));
    if (parsed.viewer !== viewer) throw new Error();
    return parsed.after;
  } catch { throw new MeetError("CURSOR_INVALID", "Refresh Meet to load the latest profiles.", 400); }
}
export function encodeMeetCursor(after: string, viewer: string) {
  return btoa(JSON.stringify({ v: 1, viewer, after })).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}
export async function requireMeetViewer(env: CloudflareEnv, viewerId: string) {
  const viewer = await env.DB.prepare('SELECT u.status, p.profile_completed_at, au."emailVerified" AS verified FROM users u JOIN "user" au ON au.id = u.id LEFT JOIN profiles p ON p.user_id = u.id WHERE u.id = ?').bind(viewerId).first<{ status: string; profile_completed_at: number | null; verified: number }>();
  if (!viewer || viewer.status !== "active") throw new MeetError("ACCOUNT_RESTRICTED", "This account is not active.", 403);
  if (!viewer.profile_completed_at) throw new MeetError("ONBOARDING_REQUIRED", "Complete your profile to meet members.", 403);
  if (env.RESEND_API_KEY?.trim() && env.TUNU_EMAIL_FROM?.trim() && !viewer.verified) throw new MeetError("EMAIL_VERIFICATION_REQUIRED", "Verify your email before meeting members.", 403);
}
async function poolFor(env: CloudflareEnv, viewerId: string, targetId: string | null = null, connection: boolean | Promise<boolean> = false) {
  // Both reads must succeed before any discovery data can be returned.
  const [, allowedConnection] = await Promise.all([requireMeetViewer(env, viewerId), connection]);
  const pool = await getDiscoveryPool(env, viewerId, null, true, targetId, allowedConnection);
  if (pool.appSettings.maintenanceMode) throw new MeetError("MAINTENANCE", pool.appSettings.maintenanceMessage, 503);
  // Native ships real members only; do not introduce beta/sample profiles.
  return pool.ranked.filter(member => !member.is_seeded);
}
type Candidate = Awaited<ReturnType<typeof getDiscoveryPool>>["ranked"][number];
export async function publicMember(env: CloudflareEnv, viewerId: string, member: Candidate, full: boolean) {
  return (await publicMembers(env, viewerId, [member], full))[0];
}
// Bounded pages hydrate in four shared queries, not a full discovery lookup per card.
export async function publicMembers(env: CloudflareEnv, viewerId: string, members: Candidate[], full: boolean) {
  if (!members.length) return [];
  const ids = members.map(member => member.user_id);
  const placeholders = ids.map(() => "?").join(",");
  const [states, photos, prompts, interests] = await Promise.all([
    env.DB.prepare(`WITH viewer AS (SELECT ? AS id) SELECT p.user_id,
      EXISTS(SELECT 1 FROM likes WHERE sender_id=v.id AND recipient_id=p.user_id) AS sent,
      EXISTS(SELECT 1 FROM matches WHERE unmatched_at IS NULL AND ((user_a_id=v.id AND user_b_id=p.user_id) OR (user_a_id=p.user_id AND user_b_id=v.id))) AS matched,
      EXISTS(SELECT 1 FROM photo_access WHERE owner_user_id=p.user_id AND viewer_user_id=v.id AND revoked_at IS NULL) AS approved
      FROM profiles p CROSS JOIN viewer v WHERE p.user_id IN (${placeholders})`).bind(viewerId,...ids).all<{user_id:string;sent:number;matched:number;approved:number}>(),
    env.DB.prepare(`SELECT user_id,id,visibility FROM profile_photos WHERE user_id IN (${placeholders}) ORDER BY is_primary DESC,position ASC,created_at ASC`).bind(...ids).all<{user_id:string;id:string;visibility:PhotoVisibility}>(),
    env.DB.prepare(`SELECT user_id,prompt_key,answer FROM profile_prompts WHERE user_id IN (${placeholders}) ORDER BY position ASC`).bind(...ids).all<{user_id:string;prompt_key:string;answer:string}>(),
    env.DB.prepare(`SELECT pi.user_id,i.id,i.label FROM profile_interests pi JOIN interests i ON i.id=pi.interest_id WHERE pi.user_id IN (${placeholders}) ORDER BY i.label ASC`).bind(...ids).all<{user_id:string;id:string;label:string}>(),
  ]);
  return members.map(member => {
    const row = states.results.find(row => row.user_id === member.user_id);
    const state = { sent:Boolean(row?.sent), matched:Boolean(row?.matched), approved:Boolean(row?.approved) };
    const memberInterests = interests.results.filter(interest => interest.user_id === member.user_id).map(({ id, label }) => ({ id, label }));
    const visiblePhotos = photos.results.filter(photo => photo.user_id === member.user_id).slice(0,6).map(photo => {
      const allowed = canSeeOriginalPhoto(photo.visibility, false, false, state.matched, state.approved);
      return { id: photo.id, visibility: photo.visibility, locked: !allowed, url: allowed ? `/api/v1/members/${member.user_id}/photos/${photo.id}` : null,
        previewUrl: !allowed ? `/api/v1/members/${member.user_id}/photos/${photo.id}/preview` : null };
    });
    return {
      id: member.user_id, displayName: member.display_name, age: member.age,
      location: [member.city, countryName(member.country_code)].filter(Boolean).join(", "),
      distance: member.show_distance && member.distance != null ? member.distance < 1 ? "Less than 1 km away" : `${Math.round(member.distance)} km away` : null,
      bio: full ? member.bio : member.bio.slice(0, 180),
      interests: full ? memberInterests : memberInterests.slice(0, 5), sharedInterests: member.sharedInterests,
      prompts: prompts.results.filter(prompt => prompt.user_id === member.user_id).slice(0, full ? 3 : 1).map(prompt => ({ key: prompt.prompt_key, question: PROFILE_PROMPT_LABELS[prompt.prompt_key] || "In my words", answer: prompt.answer })),
      intention: member.dating_intention ? labelFor(DATING_INTENTION_OPTIONS, member.dating_intention) : null,
      orientation: member.public_orientation?.replaceAll("_", " ") || null,
      zodiac: member.public_zodiac ? zodiacDisplay(member.public_zodiac) : null,
      verified: Boolean(member.is_verified), plus: Boolean(member.is_plus),
      acceptsIntroductions: Boolean(member.allow_introductions),
      photos: full ? visiblePhotos : visiblePhotos.slice(0, 1),
      interest: state.matched ? "matched" as const : state.sent ? "sent" as const : "none" as const,
    };
  });
}

export async function requireNativeMemberAccess(env: CloudflareEnv, viewerId: string, memberId: string) {
  if (!memberIdSchema.safeParse(memberId).success || memberId === viewerId) throw new MeetError("MEMBER_UNAVAILABLE", "This profile is no longer available.", 404);
  const connection = canAccessConnection(env, viewerId, memberId);
  const member = (await poolFor(env, viewerId, memberId, connection)).find(member => member.user_id === memberId);
  if (!member) throw new MeetError("MEMBER_UNAVAILABLE", "This profile is no longer available.", 404);
  return member;
}
export async function getNativeMember(env: CloudflareEnv, viewerId: string, memberId: string) {
  return publicMember(env, viewerId, await requireNativeMemberAccess(env, viewerId, memberId), true);
}
export async function getNativeMeet(env: CloudflareEnv, viewerId: string, cursor: string | null, limit: number) {
  const after = decodeMeetCursor(cursor, viewerId);
  const pool = await poolFor(env, viewerId);
  const index = after ? pool.findIndex(member => member.user_id === after) : -1;
  if (after && index < 0) throw new MeetError("CURSOR_STALE", "Meet has changed. Refresh to see the latest profiles.", 409);
  const sent = await env.DB.prepare("SELECT recipient_id FROM likes WHERE sender_id = ?").bind(viewerId).all<{ recipient_id: string }>();
  const excluded = new Set(sent.results.map(row => row.recipient_id));
  const remaining = pool.slice(index + 1).filter(member => !excluded.has(member.user_id));
  const page = remaining.slice(0, limit);
  return { members: await publicMembers(env, viewerId, page, false),
    nextCursor: remaining.length > limit ? encodeMeetCursor(page[page.length - 1].user_id, viewerId) : null };
}
