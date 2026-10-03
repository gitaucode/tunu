import { getDiscoveryPool } from "@/lib/services/discovery";
import { z } from "zod";
import type { CloudflareEnv } from "@/lib/cloudflare";
import { getAppSettings } from "@/lib/app-settings";
import { getTunuPlusStatus } from "@/lib/tunu-plus";
import { getConnectionCounts, getConnectionRows, type ConnectionKind } from "@/lib/services/connections";
import { memberIdSchema, MeetError, publicMembers, requireMeetViewer } from "@/lib/services/native-meet";
const cursorSchema = z.object({ v: z.literal(1), viewer: memberIdSchema, kind: z.enum(["matches", "received", "sent"]), time: z.number().int().nonnegative(), id: memberIdSchema }).strict();
export function decodeConnectionCursor(value: string | null, viewer: string, kind: ConnectionKind) {
  if (!value) return null;
  try {
    if (value.length > 768 || !/^[A-Za-z0-9_-]+$/.test(value)) throw new Error();
    const cursor = cursorSchema.parse(JSON.parse(atob(value.replaceAll("-", "+").replaceAll("_", "/"))));
    if (cursor.viewer !== viewer || cursor.kind !== kind) throw new Error();
    return cursor;
  } catch { throw new MeetError("CURSOR_INVALID", "Refresh to load your latest connections.", 400); }
}
export async function getNativeConnections(env: CloudflareEnv, viewer: string, kind: ConnectionKind, rawCursor: string | null, limit: number) {
  const after = decodeConnectionCursor(rawCursor, viewer, kind);
  await requireMeetViewer(env, viewer);
  const [counts, plus, settings] = await Promise.all([getConnectionCounts(env, viewer), getTunuPlusStatus(env, viewer), getAppSettings(env.DB)]);
  if (settings.maintenanceMode) throw new MeetError("MAINTENANCE", settings.maintenanceMessage, 503);
  const gated = kind === "received" && !plus.active;
  if (gated) return { kind, counts, gated: true, entries: [], nextCursor: null };
  const rows = await getConnectionRows(env, viewer, kind, limit + 1, after);
  const page = rows.slice(0, limit);
  const pool = page.length ? await getDiscoveryPool(env, viewer, null, true, null, true, page.map(row => row.user_id)) : null;
  const members = await publicMembers(env, viewer, pool?.ranked.filter(member => !member.is_seeded) || [], false);
  const byId = new Map(members.map(member => [member.id, member]));
  const entries = page.flatMap(row => {
    const member = byId.get(row.user_id);
    return member ? [{ member, createdAt:row.created_at }] : [];
  });
  const last = page[page.length - 1];
  const nextCursor = rows.length > limit && last ? btoa(JSON.stringify({ v: 1, viewer, kind, time: last.sort_at, id: last.user_id })).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "") : null;
  return { kind, counts, gated: false, entries, nextCursor };
}
