import type { CloudflareEnv } from "@/lib/cloudflare";
import { getTunuPlusStatus } from "@/lib/tunu-plus";

export type CurrentUserProfileRow = {
  display_name: string;
  date_of_birth: string;
  city: string | null;
  country_code: string | null;
  latitude: number | null;
  longitude: number | null;
  bio: string;
  dating_intention: string | null;
  profile_completed_at: number | null;
  is_discoverable: number;
  show_distance: number;
  allow_introductions: number;
  incognito_mode: number;
  photo_id: string | null;
  visibility: "public" | "after_match" | "approval_required" | null;
  interest_ids: string | null;
  interest_labels: string | null;
};

export type CurrentUserPrompt = {
  prompt_key: string;
  answer: string;
};

export type CurrentUserPhoto = {
  id: string;
  visibility: "public" | "after_match" | "approval_required";
  is_primary: number;
  position: number;
};

export type CurrentUserStructuredProfile = {
  orientation: string | null;
  orientation_custom: string | null;
  show_orientation: number;
  show_zodiac: number;
  drinking: string | null;
  smoking: string | null;
  activity_level: string | null;
  children_status: string | null;
  family_plans: string | null;
  dating_intentions: string | null;
  relationship_styles: string | null;
  pets: string | null;
  languages: string | null;
  custom_language: string | null;
  dating_privacy: string | null;
};

export async function getCurrentUserProfileData(env: CloudflareEnv, userId: string) {
  const [profile, prompts, photos, plusStatus, structured] = await Promise.all([
    env.DB.prepare(`
      SELECT
        p.display_name,
        p.date_of_birth,
        p.city,
        p.country_code,
        p.latitude,
        p.longitude,
        p.bio,
        p.dating_intention,
        p.profile_completed_at,
        p.is_discoverable,
        p.show_distance,
        COALESCE((SELECT us.allow_introductions FROM user_settings us WHERE us.user_id = p.user_id), 0) AS allow_introductions,
        COALESCE((SELECT us.incognito_mode FROM user_settings us WHERE us.user_id = p.user_id), 0) AS incognito_mode,
        pp.id AS photo_id,
        pp.visibility,
        (
          SELECT GROUP_CONCAT(i.id, '||')
          FROM profile_interests pi
          JOIN interests i ON i.id = pi.interest_id
          WHERE pi.user_id = p.user_id
        ) AS interest_ids,
        (
          SELECT GROUP_CONCAT(i.label, '||')
          FROM profile_interests pi
          JOIN interests i ON i.id = pi.interest_id
          WHERE pi.user_id = p.user_id
        ) AS interest_labels
      FROM profiles p
      LEFT JOIN profile_photos pp ON pp.user_id = p.user_id AND pp.is_primary = 1
      WHERE p.user_id = ?
      LIMIT 1
    `).bind(userId).first<CurrentUserProfileRow>(),
    env.DB.prepare(`
      SELECT prompt_key, answer
      FROM profile_prompts
      WHERE user_id = ?
      ORDER BY position ASC
      LIMIT 3
    `).bind(userId).all<CurrentUserPrompt>(),
    env.DB.prepare(`
      SELECT id, visibility, is_primary, position
      FROM profile_photos
      WHERE user_id = ?
      ORDER BY position ASC, created_at ASC
    `).bind(userId).all<CurrentUserPhoto>(),
    getTunuPlusStatus(env, userId),
    env.DB.prepare(`
      SELECT pa.orientation, pa.orientation_custom, pa.show_orientation, pa.show_zodiac,
        pa.drinking, pa.smoking, pa.activity_level, pa.children_status, pa.family_plans,
        (SELECT GROUP_CONCAT(pdi.intention, '||') FROM profile_dating_intentions pdi WHERE pdi.user_id = pa.user_id ORDER BY pdi.position) AS dating_intentions,
        (SELECT GROUP_CONCAT(prs.relationship_style, '||') FROM profile_relationship_styles prs WHERE prs.user_id = pa.user_id) AS relationship_styles,
        (SELECT GROUP_CONCAT(pp.pet_preference, '||') FROM profile_pets pp WHERE pp.user_id = pa.user_id) AS pets,
        (SELECT GROUP_CONCAT(pl.language, '||') FROM profile_languages pl WHERE pl.user_id = pa.user_id) AS languages,
        (SELECT pl.custom_label FROM profile_languages pl WHERE pl.user_id = pa.user_id AND pl.language = 'other' LIMIT 1) AS custom_language,
        (SELECT psp.dating_privacy FROM profile_sensitive_preferences psp WHERE psp.user_id = pa.user_id) AS dating_privacy
      FROM profile_attributes pa WHERE pa.user_id = ? LIMIT 1
    `).bind(userId).first<CurrentUserStructuredProfile>(),
  ]);

  return {
    profile,
    prompts: prompts.results,
    photos: photos.results,
    plusStatus,
    structured,
  };
}

export function splitStoredList(value: string | null | undefined) {
  return value?.split("||").filter(Boolean) || [];
}
