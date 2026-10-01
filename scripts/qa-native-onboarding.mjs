import assert from "node:assert/strict";
import fs from "node:fs";
import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";

const base = process.env.TUNU_QA_BASE_URL || "http://localhost:3000";
assert(["localhost", "127.0.0.1"].includes(new URL(base).hostname), "QA must only use local infrastructure");
assert(!/"remote"\s*:\s*true/.test(fs.readFileSync("wrangler.jsonc", "utf8")));
const dir = ".wrangler/state/v3/d1/miniflare-D1DatabaseObject/";
const db = new DatabaseSync(dir + fs.readdirSync(dir).find((f) => f.endsWith(".sqlite") && f !== "metadata.sqlite"));
const stamp = Date.now();
const password = `Local-QA-2026-${randomUUID()}!`;
let cookie = "";
const ids = [];
async function request(path, { method = "GET", body, status = 200, headers = {} } = {}) {
  const response = await fetch(base + path, { method, headers: { "X-TUNU-Client": "native", Cookie: cookie,
    ...(body && !(body instanceof FormData) ? { "Content-Type": "application/json" } : {}), ...headers },
    body: body instanceof FormData ? body : body === undefined ? undefined : JSON.stringify(body) });
  const result = await response.json();
  assert.equal(response.status, status, `${path}: ${JSON.stringify(result)}`);
  if (response.headers.getSetCookie().length) cookie = response.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
  return result;
}
try {
  await request("/api/v1/me", { status: 401 });
  const email = `native-onboarding-${stamp}@example.test`;
  const signup = await request("/api/auth/sign-up/email", { method: "POST", body: { name: "Native QA", email, password }, headers: { Origin: base } });
  ids.push(signup.user.id);
  const initial = await request("/api/v1/onboarding/profile");
  assert.equal(initial.data.current.onboarding.complete, false);
  assert.equal(initial.data.current.profile, null);
  const config = initial.data.configuration;
  console.log("PASS unauthenticated rejection, native signup and configuration");
  for (const body of [null, [], { stage: "complete" }, { stage: "basics", displayName: "QA", dateOfBirth: "2020-01-01" }, { stage: "basics", displayName: "QA", dateOfBirth: "1995-02-30" }, { stage: "draft", bio: { nested: true } }]) {
    await request("/api/v1/onboarding/profile", { method: "POST", body, status: 400 });
  }
  const basics = await request("/api/v1/onboarding/profile", { method: "POST", body: { stage: "basics", displayName: "Native QA", dateOfBirth: "1995-01-15", userId: "someone-else" } });
  assert.equal(basics.data.current.user.id, signup.user.id);
  assert.equal(basics.data.current.profile.dateOfBirth, "1995-01-15");
  const answers = { displayName: "Native QA", dateOfBirth: "1995-01-15", showZodiac: true, city: "Nairobi", countryCode: "KE",
    ...config.defaults, bio: "I love bookshops, hiking and thoughtful conversations.", datingIntentions: [config.intentions[0][0]],
    relationshipStyles: [config.relationshipStyles[0][0]], orientation: config.orientations[0][0], showOrientation: false,
    interests: config.interestGroups.flatMap(([, options]) => options.map(([id]) => id)).slice(0, config.minInterests),
    prompts: config.prompts.slice(0, 2).map(([promptKey]) => ({ promptKey, answer: "A thoughtful answer for local QA." })),
    drinking: config.drinking[0][0], smoking: config.smoking[0][0], activityLevel: config.activity[0][0], pets: [config.pets[0][0]],
    childrenStatus: config.children[0][0], familyPlans: config.familyPlans[0][0], languages: [config.languages[0][0]], datingPrivacy: config.datingPrivacy[0][0] };
  await request("/api/v1/onboarding/profile", { method: "POST", body: { ...answers, stage: "draft", step: 8, isDiscoverable: true } });
  const resumed = await request("/api/v1/onboarding/profile");
  assert.equal(resumed.data.draft.step, 8);
  assert.equal(resumed.data.draft.answers.bio, answers.bio);
  assert.equal(resumed.data.draft.answers.isDiscoverable, undefined);
  assert.equal(resumed.data.current.onboarding.complete, false);
  await request("/api/v1/onboarding/profile", { method: "POST", body: { ...answers, stage: "complete" }, status: 400 });
  await request("/api/v1/onboarding/profile", { method: "POST", body: { stage: "draft", step: 13 }, status: 400 });
  await request("/api/v1/onboarding/profile", { method: "POST", body: { stage: "draft", orientation: "made-up" }, status: 400 });
  await request("/api/v1/onboarding/profile", { method: "POST", body: { stage: "draft" }, status: 403, headers: { Origin: "https://attacker.example", "Sec-Fetch-Site": "cross-site" } });
  console.log("PASS adult/date/input validation, ownership, draft persistence and CSRF protection");
  async function photos(visibility = "public", invalid = false) {
    const form = new FormData(); form.append("visibility", visibility);
    for (let i = 0; i < 2; i++) form.append("photos", new Blob([invalid ? "fake" : fs.readFileSync("public/marketing/step-profile.webp")], { type: "image/webp" }), `photo-${i}.webp`);
    return request("/api/v1/onboarding/photos", { method: "POST", body: form, status: invalid ? 400 : 200 });
  }
  await photos("public", true);
  const uploaded = await photos("approval_required");
  assert.equal(uploaded.data.current.profile.photos.length, 2);
  assert.deepEqual(uploaded.data.current.profile.photos.map((photo) => photo.position), [0, 1]);
  assert.equal(uploaded.data.current.profile.photos[0].isPrimary, true);
  assert.equal(uploaded.data.current.profile.photos[0].visibility, "approval_required");
  const photo = await fetch(base + uploaded.data.current.profile.photos[0].url, { headers: { Cookie: cookie } });
  assert.equal(photo.status, 200); assert.match(photo.headers.get("content-type"), /webp/);
  const other = await request("/api/auth/sign-up/email", { method: "POST", body: { name: "Other QA", email: `native-other-${stamp}@example.test`, password }, headers: { Origin: base } });
  ids.push(other.user.id);
  const preview = await fetch(base + uploaded.data.current.profile.photos[0].url, { headers: { Cookie: cookie } });
  assert.match(preview.headers.get("content-type"), /svg/);
  assert.equal((await request("/api/v1/onboarding/profile")).data.draft, null);
  await request("/api/auth/sign-out", { method: "POST", body: {}, headers: { Origin: base } });
  await request("/api/auth/sign-in/email", { method: "POST", body: { email, password }, headers: { Origin: base } });
  console.log("PASS native multipart upload, order, ownership, private photo access and account isolation");
  const done = await request("/api/v1/onboarding/profile", { method: "POST", body: { ...answers, stage: "complete" } });
  assert.equal(done.data.current.onboarding.complete, true);
  assert.equal(done.data.current.profile.bio, answers.bio);
  assert.equal(done.data.current.profile.structured.datingPrivacy, answers.datingPrivacy);
  assert.equal(done.data.current.profile.preferences.minAge, answers.minAge);
  assert.equal(done.data.current.profile.prompts.length, 2);
  assert.equal((await request("/api/v1/onboarding/profile")).data.draft, null);
  await request("/api/v1/onboarding/profile", { method: "POST", body: { stage: "draft" }, status: 409 });
  await request("/api/v1/onboarding/profile", { method: "POST", body: { ...answers, stage: "complete" }, status: 409 });
  const restored = await request("/api/v1/me");
  assert.equal(restored.data.onboarding.complete, true);
  await request("/api/auth/sign-out", { method: "POST", body: {}, headers: { Origin: base } });
  cookie = ""; await request("/api/v1/me", { status: 401 });
  await request("/api/auth/sign-in/email", { method: "POST", body: { email, password }, headers: { Origin: base } });
  assert.equal((await request("/api/v1/me")).data.onboarding.complete, true);
  console.log("PASS completion, canonical restoration, logout and login again");
  const stored = db.prepare("SELECT profile_completed_at, bio FROM profiles WHERE user_id = ?").get(signup.user.id);
  assert.ok(stored.profile_completed_at); assert.equal(stored.bio, answers.bio);
  console.log("PASS data persisted in local D1 — QA COMPLETE");
} finally {
  // Only remove the accounts created by this run. R2 fixtures remain local to Miniflare.
  db.exec("PRAGMA foreign_keys = ON");
  for (const id of ids) db.prepare("DELETE FROM users WHERE id = ?").run(id);
  db.close();
}
