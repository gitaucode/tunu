import type { CloudflareEnv } from "@/lib/cloudflare";
import { z } from "zod";
import * as attributes from "@/lib/profile-attributes";
import { MAX_PROFILE_INTERESTS, MIN_PROFILE_INTERESTS, PROFILE_ATTRIBUTE_IDS, type StructuredProfileInput } from "@/lib/profile-attributes";
import { PROFILE_PROMPTS } from "@/lib/profile-prompts";
import { getTunuPlusStatus } from "@/lib/tunu-plus";
import { onboardingAnswersSchema, getOnboardingConfiguration } from "@/lib/services/onboarding-draft";
import { getCurrentUserResponse } from "@/lib/services/current-user-response";
export class ProfileSettingsError extends Error { constructor(message:string,public status=400){super(message);} }
const ALLOWED_VISIBILITY = new Set(["public", "after_match", "approval_required"]);
const ALLOWED_PROMPTS = new Set<string>(PROFILE_PROMPTS.map(([key]) => key));
const choice=(set:Set<string>)=>z.string().refine(value=>set.has(value),"Choose a valid option.");
const structuredSchema=onboardingAnswersSchema.pick({datingIntentions:true,relationshipStyles:true,orientation:true,orientationCustom:true,showOrientation:true,showZodiac:true,drinking:true,smoking:true,activityLevel:true,pets:true,childrenStatus:true,familyPlans:true,languages:true,customLanguage:true,datingPrivacy:true}).strict();
export const profilePatchSchema=z.object({
 displayName:z.string().trim().min(2).max(40).optional(),city:z.string().trim().min(1).max(80).optional(),
 latitude:z.number().min(-90).max(90).optional(),longitude:z.number().min(-180).max(180).optional(),bio:z.string().trim().min(20).max(500).optional(),
 datingIntention:choice(PROFILE_ATTRIBUTE_IDS.datingIntentions).optional(),interests:z.array(choice(PROFILE_ATTRIBUTE_IDS.interests)).min(MIN_PROFILE_INTERESTS).max(MAX_PROFILE_INTERESTS).refine(values=>new Set(values).size===values.length,"Choose different interests.").optional(),
 photoVisibility:z.enum(["public","after_match","approval_required"]).optional(),isDiscoverable:z.boolean().optional(),showDistance:z.boolean().optional(),allowIntroductions:z.boolean().optional(),incognitoMode:z.boolean().optional(),structuredProfile:structuredSchema.optional(),
}).strict().refine(body=>Object.keys(body).length>0,"No profile changes supplied.").refine(body=>(body.latitude===undefined)===(body.longitude===undefined),"Provide both location coordinates.");
export const preferencesSchema=z.object({minAge:z.number().int().min(18).max(99).default(21),maxAge:z.number().int().min(18).max(99).default(45),maxDistanceKm:z.number().min(1).max(500).default(50),showPrivatePhotoProfiles:z.boolean().default(true),plusIntention:choice(PROFILE_ATTRIBUTE_IDS.datingIntentions).nullable().optional(),plusInterestId:choice(PROFILE_ATTRIBUTE_IDS.interests).nullable().optional(),plusVerifiedOnly:z.boolean().default(false),plusNewMembersOnly:z.boolean().default(false),plusCompleteProfilesOnly:z.boolean().default(false)}).strict().refine(body=>body.maxAge>=body.minAge,"Choose a valid age range.");
export const promptsSchema=z.object({prompts:z.array(z.object({promptKey:choice(ALLOWED_PROMPTS),answer:z.string().trim().min(2).max(180)}).strict()).min(2).max(3).refine(values=>new Set(values.map(v=>v.promptKey)).size===values.length,"Choose different prompts.")}).strict();
function parse<T>(schema:z.ZodType<T>,input:unknown):T {
 const result=schema.safeParse(input);
 if(!result.success){
  const issue=result.error.issues[0],field=String(issue?.path[0]??'');
  const messages:Record<string,string>={displayName:"Choose a display name between 2 and 40 characters.",city:"Add a valid city.",bio:"Write a bio between 20 and 500 characters.",interests:"Choose between 5 and 8 different interests.",latitude:"Provide valid location coordinates.",longitude:"Provide valid location coordinates.",structuredProfile:"Complete your profile details with valid choices.",prompts:"Choose 2–3 different prompts and answer each in 2–180 characters.",minAge:"Choose a valid age range (18–99).",maxAge:"Choose a valid age range (18–99).",maxDistanceKm:"Distance must be between 1 and 500 km.",plusIntention:"Choose a valid TUNU+ dating intention filter.",plusInterestId:"Choose a valid TUNU+ interest filter."};
  throw new ProfileSettingsError(messages[field]||"Choose valid settings and try again.");
 }
 return result.data;
}
export async function requireSettingsMember(env:CloudflareEnv,userId:string){
 const row=await env.DB.prepare("SELECT u.status,p.profile_completed_at FROM users u LEFT JOIN profiles p ON p.user_id=u.id WHERE u.id=?").bind(userId).first<{status:string;profile_completed_at:number|null}>();
 if(!row||['suspended','banned','deleted'].includes(row.status))throw new ProfileSettingsError("This account is not active.",403);
 if(!row.profile_completed_at)throw new ProfileSettingsError("Complete onboarding before managing your profile.",409);
}
function uniqueAllowed(values: unknown, allowed: Set<string>) {
  if (!Array.isArray(values)) return [];
  return [...new Set(values.filter((value): value is string => typeof value === "string" && allowed.has(value)))];
}

type ProfilePatch = {
  displayName?: string;
  city?: string;
  latitude?: number;
  longitude?: number;
  bio?: string;
  datingIntention?: string;
  interests?: string[];
  photoVisibility?: string;
  isDiscoverable?: boolean;
  showDistance?: boolean;
  allowIntroductions?: boolean;
  incognitoMode?: boolean;
  structuredProfile?: StructuredProfileInput;
};

export async function updateProfile(env:CloudflareEnv,userId:string,input:unknown){
 await requireSettingsMember(env,userId);const body:ProfilePatch=parse(profilePatchSchema,input);
  const now = Math.floor(Date.now() / 1000);
  const statements: ReturnType<typeof env.DB.prepare>[] = [];

  if (body.displayName !== undefined) {
    const displayName = String(body.displayName).trim();
    if (displayName.length < 2 || displayName.length > 40) {
      throw new ProfileSettingsError("Choose a display name between 2 and 40 characters.",400);
    }
    statements.push(env.DB.prepare("UPDATE profiles SET display_name = ?, updated_at = ? WHERE user_id = ?")
      .bind(displayName, now, userId));
  }

  if (body.city !== undefined) {
    const city = String(body.city).trim();
    if (!city || city.length > 80) {
      throw new ProfileSettingsError("Add a valid city.",400);
    }
    const existing = await env.DB.prepare("SELECT city FROM profiles WHERE user_id = ?")
      .bind(userId)
      .first<{ city: string | null }>();
    const cityChanged = (existing?.city || "").trim().toLowerCase() !== city.toLowerCase();
    if (cityChanged) {
      statements.push(env.DB.prepare("UPDATE profiles SET city = ?, latitude = NULL, longitude = NULL, updated_at = ? WHERE user_id = ?")
        .bind(city, now, userId));
    } else {
      statements.push(env.DB.prepare("UPDATE profiles SET city = ?, updated_at = ? WHERE user_id = ?")
        .bind(city, now, userId));
    }
  }

  if (body.latitude !== undefined || body.longitude !== undefined) {
    const latitude = Number(body.latitude);
    const longitude = Number(body.longitude);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
      throw new ProfileSettingsError("Location coordinates are invalid.",400);
    }
    statements.push(env.DB.prepare("UPDATE profiles SET latitude = ?, longitude = ?, updated_at = ? WHERE user_id = ?")
      .bind(latitude, longitude, now, userId));
  }

  if (body.bio !== undefined) {
    const bio = String(body.bio).trim();
    if (bio.length < 20 || bio.length > 500) {
      throw new ProfileSettingsError("Write a bio between 20 and 500 characters.",400);
    }
    statements.push(env.DB.prepare("UPDATE profiles SET bio = ?, updated_at = ? WHERE user_id = ?")
      .bind(bio, now, userId));
  }

  if (body.datingIntention !== undefined) {
    const datingIntention = String(body.datingIntention).trim();
    if (!PROFILE_ATTRIBUTE_IDS.datingIntentions.has(datingIntention)) {
      throw new ProfileSettingsError("Choose a valid dating intention.",400);
    }
    statements.push(env.DB.prepare("UPDATE profiles SET dating_intention = ?, updated_at = ? WHERE user_id = ?")
      .bind(datingIntention, now, userId));
    statements.push(env.DB.prepare("DELETE FROM profile_dating_intentions WHERE user_id = ?").bind(userId));
    statements.push(env.DB.prepare("INSERT INTO profile_dating_intentions (user_id, intention, position) VALUES (?, ?, 0)")
      .bind(userId, datingIntention));
  }

  if (body.interests !== undefined) {
    const interests = uniqueAllowed(body.interests, PROFILE_ATTRIBUTE_IDS.interests);
    if (interests.length < MIN_PROFILE_INTERESTS || interests.length > MAX_PROFILE_INTERESTS) {
      throw new ProfileSettingsError(`Choose between ${MIN_PROFILE_INTERESTS} and ${MAX_PROFILE_INTERESTS} interests.`,400);
    }
    statements.push(env.DB.prepare("DELETE FROM profile_interests WHERE user_id = ?").bind(userId));
    for (const interestId of interests) {
      statements.push(env.DB.prepare("INSERT INTO profile_interests (user_id, interest_id) VALUES (?, ?)")
        .bind(userId, interestId));
    }
  }

  if (body.structuredProfile !== undefined) {
    const input = body.structuredProfile;
    const datingIntentions = uniqueAllowed(input.datingIntentions, PROFILE_ATTRIBUTE_IDS.datingIntentions);
    const relationshipStyles = uniqueAllowed(input.relationshipStyles, PROFILE_ATTRIBUTE_IDS.relationshipStyles);
    const pets = uniqueAllowed(input.pets, PROFILE_ATTRIBUTE_IDS.pets);
    const languages = uniqueAllowed(input.languages, PROFILE_ATTRIBUTE_IDS.languages);
    const orientation = String(input.orientation || "");
    const orientationCustom = String(input.orientationCustom || "").trim();
    const drinking = String(input.drinking || "");
    const smoking = String(input.smoking || "");
    const activityLevel = String(input.activityLevel || "");
    const childrenStatus = String(input.childrenStatus || "");
    const familyPlans = String(input.familyPlans || "");
    const customLanguage = String(input.customLanguage || "").trim();
    const datingPrivacy = String(input.datingPrivacy || "");

    if (
      (input.showOrientation !== undefined && typeof input.showOrientation !== "boolean") ||
      (input.showZodiac !== undefined && typeof input.showZodiac !== "boolean")
    ) {
      throw new ProfileSettingsError("Profile visibility choices are invalid.",400);
    }
    if (!datingIntentions.length || !relationshipStyles.length) {
      throw new ProfileSettingsError("Choose at least one dating intention and relationship style.",400);
    }
    if (
      !PROFILE_ATTRIBUTE_IDS.orientations.has(orientation) ||
      (orientation === "self_describe" && (orientationCustom.length < 2 || orientationCustom.length > 60))
    ) {
      throw new ProfileSettingsError("Choose a valid identity description.",400);
    }
    if (!PROFILE_ATTRIBUTE_IDS.drinking.has(drinking) || !PROFILE_ATTRIBUTE_IDS.smoking.has(smoking) || !PROFILE_ATTRIBUTE_IDS.activity.has(activityLevel)) {
      throw new ProfileSettingsError("Complete the lifestyle fields.",400);
    }
    if (!pets.length || !PROFILE_ATTRIBUTE_IDS.children.has(childrenStatus) || !PROFILE_ATTRIBUTE_IDS.familyPlans.has(familyPlans)) {
      throw new ProfileSettingsError("Complete the pets and family fields.",400);
    }
    if (!languages.length || (languages.includes("other") && (customLanguage.length < 2 || customLanguage.length > 60))) {
      throw new ProfileSettingsError("Choose your languages and name the other language.",400);
    }
    if (!PROFILE_ATTRIBUTE_IDS.datingPrivacy.has(datingPrivacy)) {
      throw new ProfileSettingsError("Choose a dating privacy preference.",400);
    }

    statements.push(
      env.DB.prepare("UPDATE profiles SET dating_intention = ?, updated_at = ? WHERE user_id = ?")
        .bind(datingIntentions[0], now, userId),
      env.DB.prepare(`
        INSERT INTO profile_attributes
          (user_id, orientation, orientation_custom, show_orientation, show_zodiac, drinking, smoking,
           activity_level, children_status, family_plans, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(user_id) DO UPDATE SET orientation = excluded.orientation,
          orientation_custom = excluded.orientation_custom, show_orientation = excluded.show_orientation,
          show_zodiac = excluded.show_zodiac, drinking = excluded.drinking, smoking = excluded.smoking,
          activity_level = excluded.activity_level, children_status = excluded.children_status,
          family_plans = excluded.family_plans, updated_at = excluded.updated_at
      `).bind(userId, orientation, orientation === "self_describe" ? orientationCustom : null,
        orientation !== "prefer_not_say" && input.showOrientation === true ? 1 : 0, input.showZodiac === false ? 0 : 1,
        drinking, smoking, activityLevel, childrenStatus, familyPlans, now),
      env.DB.prepare(`
        INSERT INTO profile_sensitive_preferences (user_id, dating_privacy, updated_at)
        VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET
          dating_privacy = excluded.dating_privacy, updated_at = excluded.updated_at
      `).bind(userId, datingPrivacy, now),
      env.DB.prepare("DELETE FROM profile_dating_intentions WHERE user_id = ?").bind(userId),
      env.DB.prepare("DELETE FROM profile_relationship_styles WHERE user_id = ?").bind(userId),
      env.DB.prepare("DELETE FROM profile_pets WHERE user_id = ?").bind(userId),
      env.DB.prepare("DELETE FROM profile_languages WHERE user_id = ?").bind(userId),
      ...datingIntentions.map((value, position) => env.DB.prepare(
        "INSERT INTO profile_dating_intentions (user_id, intention, position) VALUES (?, ?, ?)",
      ).bind(userId, value, position)),
      ...relationshipStyles.map((value) => env.DB.prepare(
        "INSERT INTO profile_relationship_styles (user_id, relationship_style) VALUES (?, ?)",
      ).bind(userId, value)),
      ...pets.map((value) => env.DB.prepare(
        "INSERT INTO profile_pets (user_id, pet_preference) VALUES (?, ?)",
      ).bind(userId, value)),
      ...languages.map((value) => env.DB.prepare(
        "INSERT INTO profile_languages (user_id, language, custom_label) VALUES (?, ?, ?)",
      ).bind(userId, value, value === "other" ? customLanguage : null)),
    );
  }

  if (body.photoVisibility !== undefined) {
    const photoVisibility = String(body.photoVisibility);
    if (!ALLOWED_VISIBILITY.has(photoVisibility)) {
      throw new ProfileSettingsError("Choose a valid photo privacy setting.",400);
    }
    statements.push(env.DB.prepare("UPDATE profile_photos SET visibility = ? WHERE user_id = ?")
      .bind(photoVisibility, userId));
  }

  if (body.isDiscoverable !== undefined) {
    statements.push(env.DB.prepare("UPDATE profiles SET is_discoverable = ?, updated_at = ? WHERE user_id = ?")
      .bind(body.isDiscoverable ? 1 : 0, now, userId));
  }

  if (body.showDistance !== undefined) {
    statements.push(env.DB.prepare("UPDATE profiles SET show_distance = ?, updated_at = ? WHERE user_id = ?")
      .bind(body.showDistance ? 1 : 0, now, userId));
  }

  if (body.allowIntroductions !== undefined) {
    statements.push(env.DB.prepare(`
      INSERT INTO user_settings (user_id, allow_introductions, updated_at)
      VALUES (?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET
        allow_introductions = excluded.allow_introductions,
        updated_at = excluded.updated_at
    `).bind(userId, body.allowIntroductions ? 1 : 0, now));
  }

  if (body.incognitoMode !== undefined) {
    if (body.incognitoMode) {
      const plusStatus = await getTunuPlusStatus(env, userId);
      if (!plusStatus.active) {
        throw new ProfileSettingsError("Incognito mode is a TUNU+ feature.",403);
      }
    }

    statements.push(env.DB.prepare(`
      INSERT INTO user_settings (user_id, incognito_mode, updated_at)
      VALUES (?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET
        incognito_mode = excluded.incognito_mode,
        updated_at = excluded.updated_at
    `).bind(userId, body.incognitoMode ? 1 : 0, now));
  }

  if (!statements.length) {
    throw new ProfileSettingsError("No profile changes supplied.",400);
  }

  await env.DB.batch(statements);
}
export async function updatePreferences(env:CloudflareEnv,userId:string,input:unknown){
 await requireSettingsMember(env,userId);const body=parse(preferencesSchema,input);
  const minAge = Number(body.minAge ?? 21);
  const maxAge = Number(body.maxAge ?? 45);
  const maxDistanceKm = Number(body.maxDistanceKm ?? 50);
  const showPrivatePhotoProfiles = body.showPrivatePhotoProfiles !== false;
  const plusIntention = String(body.plusIntention || "").trim() || null;
  const plusInterestId = String(body.plusInterestId || "").trim() || null;
  const plusVerifiedOnly = body.plusVerifiedOnly === true;
  const plusNewMembersOnly = body.plusNewMembersOnly === true;
  const plusCompleteProfilesOnly = body.plusCompleteProfilesOnly === true;

  if (!Number.isInteger(minAge) || !Number.isInteger(maxAge) || minAge < 18 || maxAge < minAge || maxAge > 99) {
    throw new ProfileSettingsError("Choose a valid age range.",400);
  }
  if (!Number.isFinite(maxDistanceKm) || maxDistanceKm < 1 || maxDistanceKm > 500) {
    throw new ProfileSettingsError("Distance must be between 1 and 500 km.",400);
  }
  if (plusIntention && !PROFILE_ATTRIBUTE_IDS.datingIntentions.has(plusIntention)) {
    throw new ProfileSettingsError("Choose a valid TUNU+ dating intention filter.",400);
  }
  if (plusInterestId && !PROFILE_ATTRIBUTE_IDS.interests.has(plusInterestId)) {
    throw new ProfileSettingsError("Choose a valid TUNU+ interest filter.",400);
  }

  const hasAdvancedFilters = Boolean(
    plusIntention || plusInterestId || plusVerifiedOnly || plusNewMembersOnly || plusCompleteProfilesOnly,
  );
  if (hasAdvancedFilters) {
    const plusStatus = await getTunuPlusStatus(env, userId);
    if (!plusStatus.active) {
      throw new ProfileSettingsError("Advanced filters are a TUNU+ feature.",403);
    }
  }

  const now = Math.floor(Date.now() / 1000);
  await env.DB.prepare(`
    INSERT INTO dating_preferences (
      user_id, min_age, max_age, max_distance_km, show_private_photo_profiles,
      plus_intention, plus_interest_id, plus_verified_only, plus_new_members_only, plus_complete_profiles_only,
      updated_at
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET
      min_age = excluded.min_age,
      max_age = excluded.max_age,
      max_distance_km = excluded.max_distance_km,
      show_private_photo_profiles = excluded.show_private_photo_profiles,
      plus_intention = excluded.plus_intention,
      plus_interest_id = excluded.plus_interest_id,
      plus_verified_only = excluded.plus_verified_only,
      plus_new_members_only = excluded.plus_new_members_only,
      plus_complete_profiles_only = excluded.plus_complete_profiles_only,
      updated_at = excluded.updated_at
  `).bind(
    userId,
    minAge,
    maxAge,
    maxDistanceKm,
    showPrivatePhotoProfiles ? 1 : 0,
    plusIntention,
    plusInterestId,
    plusVerifiedOnly ? 1 : 0,
    plusNewMembersOnly ? 1 : 0,
    plusCompleteProfilesOnly ? 1 : 0,
    now,
  ).run();

}
export async function updatePrompts(env:CloudflareEnv,userId:string,input:unknown){
 await requireSettingsMember(env,userId);const body=parse(promptsSchema,input);
  const prompts = (body.prompts || []).map((item) => ({
    promptKey: String(item.promptKey || ""),
    answer: String(item.answer || "").trim(),
  })).filter((item) => item.promptKey || item.answer);

  if (prompts.length < 2 || prompts.length > 3) {
    throw new ProfileSettingsError("Choose at least two and up to three prompts.",400);
  }
  if (new Set(prompts.map((item) => item.promptKey)).size !== prompts.length) {
    throw new ProfileSettingsError("Choose different prompts.",400);
  }
  for (const prompt of prompts) {
    if (!ALLOWED_PROMPTS.has(prompt.promptKey)) {
      throw new ProfileSettingsError("Choose a valid prompt.",400);
    }
    if (prompt.answer.length < 2 || prompt.answer.length > 180) {
      throw new ProfileSettingsError("Prompt answers must be between 2 and 180 characters.",400);
    }
  }

  const statements = [
    env.DB.prepare("DELETE FROM profile_prompts WHERE user_id = ?").bind(userId),
    ...prompts.map((prompt, position) => env.DB.prepare(`
      INSERT INTO profile_prompts (id, user_id, prompt_key, answer, position)
      VALUES (?, ?, ?, ?, ?)
    `).bind(crypto.randomUUID(), userId, prompt.promptKey, prompt.answer, position)),
  ];
  await env.DB.batch(statements);
}
export async function getProfileSettings(env:CloudflareEnv,session:Parameters<typeof getCurrentUserResponse>[1]) {
 const userId=session.user.id;await requireSettingsMember(env,userId);
 const [current,base,prefs]=await Promise.all([getCurrentUserResponse(env,session),getOnboardingConfiguration(env),env.DB.prepare("SELECT min_age,max_age,max_distance_km,show_private_photo_profiles,plus_intention,plus_interest_id,plus_verified_only,plus_new_members_only,plus_complete_profiles_only FROM dating_preferences WHERE user_id=?").bind(userId).first<{min_age:number;max_age:number;max_distance_km:number;show_private_photo_profiles:number;plus_intention:string|null;plus_interest_id:string|null;plus_verified_only:number;plus_new_members_only:number;plus_complete_profiles_only:number}>()]);
 const active=current.plus.active;
 const legacy=attributes.LEGACY_PROFILE_INTEREST_OPTIONS.filter(([id])=>current.profile?.interests.some(i=>i.id===id));
 return {current,configuration:{...base,intentions:attributes.DATING_INTENTION_OPTIONS,interestGroups:[...attributes.PROFILE_INTEREST_GROUPS,...(legacy.length?[["Your existing interests",legacy]]:[])],minInterests:MIN_PROFILE_INTERESTS,maxInterests:MAX_PROFILE_INTERESTS,photos:{min:1,max:6,maxBytes:8*1024*1024}},preferences:{minAge:prefs?.min_age??21,maxAge:prefs?.max_age??45,maxDistanceKm:prefs?.max_distance_km??50,showPrivatePhotoProfiles:prefs?.show_private_photo_profiles!==0,plusIntention:active?prefs?.plus_intention??null:null,plusInterestId:active?prefs?.plus_interest_id??null:null,plusVerifiedOnly:active&&Boolean(prefs?.plus_verified_only),plusNewMembersOnly:active&&Boolean(prefs?.plus_new_members_only),plusCompleteProfilesOnly:active&&Boolean(prefs?.plus_complete_profiles_only)}};
}
