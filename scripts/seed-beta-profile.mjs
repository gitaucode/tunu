import { readFileSync, existsSync, writeFileSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, extname } from "node:path";
import { spawnSync } from "node:child_process";

const ROOT = process.cwd();
const DEFINITIONS_PATH = resolve(ROOT, "seed-assets/profiles/profiles.json");
const WRANGLER_CLI = resolve(ROOT, "node_modules/wrangler/bin/wrangler.js");
const BUCKET = "violet-profile-photos";
const DATABASE = "violet-db";
const requestedSlug = process.argv[2] && !process.argv[2].startsWith("--") ? process.argv[2] : null;
const dryRun = process.argv.includes("--dry-run");

function sql(value) {
  if (value === null || value === undefined) return "NULL";
  if (typeof value === "number") return String(value);
  return `'${String(value).replaceAll("'", "''")}'`;
}

function wrangler(args) {
  if (!existsSync(WRANGLER_CLI)) {
    throw new Error(`Wrangler CLI not found at ${WRANGLER_CLI}. Run npm install first.`);
  }

  const result = spawnSync(process.execPath, [WRANGLER_CLI, ...args], {
    cwd: ROOT,
    stdio: "inherit",
    shell: false,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`Wrangler command failed (${result.status}): ${args.join(" ")}`);
}

function contentType(filename) {
  const ext = extname(filename).toLowerCase();
  if (ext === ".png") return "image/png";
  if (ext === ".webp") return "image/webp";
  return "image/jpeg";
}

function buildSql(profile) {
  const lines = [];
  const verified = profile.verified ? 1 : 0;
  lines.push("PRAGMA foreign_keys = ON;");
  lines.push(`INSERT INTO users (id,email,status,email_verified_at,created_at,updated_at)
VALUES (${sql(profile.userId)},${sql(profile.email)},'active',unixepoch(),unixepoch(),unixepoch())
ON CONFLICT(id) DO UPDATE SET email=excluded.email,status='active',email_verified_at=COALESCE(users.email_verified_at,unixepoch()),updated_at=unixepoch();`);

  lines.push(`INSERT INTO profiles (
  user_id,display_name,date_of_birth,city,country_code,latitude,longitude,show_distance,bio,dating_intention,is_discoverable,profile_completed_at,created_at,updated_at,is_seeded,is_verified
) VALUES (
  ${sql(profile.userId)},${sql(profile.displayName)},${sql(profile.dateOfBirth)},${sql(profile.city)},${sql(profile.countryCode)},NULL,NULL,0,${sql(profile.bio)},${sql(profile.datingIntention)},1,unixepoch(),unixepoch(),unixepoch(),1,${verified}
)
ON CONFLICT(user_id) DO UPDATE SET
  display_name=excluded.display_name,
  date_of_birth=excluded.date_of_birth,
  city=excluded.city,
  country_code=excluded.country_code,
  latitude=NULL,
  longitude=NULL,
  show_distance=0,
  bio=excluded.bio,
  dating_intention=excluded.dating_intention,
  is_discoverable=1,
  profile_completed_at=unixepoch(),
  updated_at=unixepoch(),
  is_seeded=1,
  is_verified=${verified};`);

  lines.push(`INSERT INTO user_settings (user_id,allow_introductions,updated_at)
VALUES (${sql(profile.userId)},0,unixepoch())
ON CONFLICT(user_id) DO UPDATE SET allow_introductions=0,updated_at=unixepoch();`);

  lines.push(`DELETE FROM profile_interests WHERE user_id=${sql(profile.userId)};`);
  for (const interest of profile.interests || []) {
    lines.push(`INSERT OR IGNORE INTO profile_interests (user_id,interest_id) VALUES (${sql(profile.userId)},${sql(interest)});`);
  }

  lines.push(`DELETE FROM profile_prompts WHERE user_id=${sql(profile.userId)};`);
  for (const [index, prompt] of (profile.prompts || []).entries()) {
    lines.push(`INSERT INTO profile_prompts (id,user_id,prompt_key,answer,position) VALUES (${sql(`${profile.userId}:prompt:${index + 1}`)},${sql(profile.userId)},${sql(prompt.key)},${sql(prompt.answer)},${index});`);
  }

  lines.push(`DELETE FROM profile_photos WHERE user_id=${sql(profile.userId)};`);
  for (const [index, filename] of profile.photos.entries()) {
    const photoNumber = String(index + 1).padStart(2, "0");
    const photoId = `${profile.userId}:photo:${photoNumber}`;
    const r2Key = `seeded/${profile.slug}/${filename}`;
    const blurredKey = `seeded/${profile.slug}/blurred/${filename}`;
    lines.push(`INSERT INTO profile_photos (
      id,user_id,r2_key,blurred_r2_key,thumbnail_r2_key,visibility,position,is_primary,moderation_status,created_at
    ) VALUES (
      ${sql(photoId)},${sql(profile.userId)},${sql(r2Key)},${sql(blurredKey)},NULL,'public',${index},${index === 0 ? 1 : 0},'approved',unixepoch()
    );`);
  }

  return `${lines.join("\n\n")}\n`;
}

if (!existsSync(DEFINITIONS_PATH)) {
  throw new Error(`Missing profile definitions: ${DEFINITIONS_PATH}`);
}

const definitions = JSON.parse(readFileSync(DEFINITIONS_PATH, "utf8"));
const profiles = requestedSlug
  ? definitions.filter((profile) => profile.slug === requestedSlug)
  : definitions;

if (!profiles.length) {
  throw new Error(requestedSlug ? `No beta profile named "${requestedSlug}".` : "No beta profiles configured.");
}

for (const profile of profiles) {
  const profileDir = resolve(ROOT, "seed-assets/profiles", profile.slug);
  console.log(`\nSeeding ${profile.displayName} (${profile.slug})...`);

  for (const filename of profile.photos) {
    const localPath = resolve(profileDir, filename);
    if (!existsSync(localPath)) {
      throw new Error(`Missing image: ${localPath}`);
    }
  }

  if (!dryRun) {
    for (const filename of profile.photos) {
      const localPath = resolve(profileDir, filename);
      const r2Key = `seeded/${profile.slug}/${filename}`;
      console.log(`Uploading ${filename} -> ${r2Key}`);
      wrangler([
        "r2", "object", "put", `${BUCKET}/${r2Key}`,
        "--remote",
        "--force",
        `--file=${localPath}`,
        `--content-type=${contentType(filename)}`,
      ]);
    }
  }

  const sqlText = buildSql(profile);
  const tempSql = join(tmpdir(), `tunu-seed-${profile.slug}-${Date.now()}.sql`);
  writeFileSync(tempSql, sqlText, "utf8");

  try {
    if (dryRun) {
      console.log(sqlText);
    } else {
      console.log(`Writing ${profile.displayName} to ${DATABASE}...`);
      wrangler(["d1", "execute", DATABASE, "--remote", `--file=${tempSql}`]);
    }
  } finally {
    if (existsSync(tempSql)) unlinkSync(tempSql);
  }

  console.log(`${dryRun ? "Checked" : "Seeded"} ${profile.displayName}.`);
}

if (!dryRun) {
  console.log("\nDone. These profiles are app-only beta test profiles and cannot log in through Better Auth.");
}
