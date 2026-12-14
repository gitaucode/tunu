// Creates (or reuses) one fully onboarded account on the LOCAL dev backend,
// so the native app can be signed in without going through signup/onboarding.
// Usage: node scripts/dev-account.mjs   (backend must be running: npx next dev)
// Credentials are written to .qa/dev-account.json (gitignored).
import assert from "node:assert/strict";
import fs from "node:fs";
import { randomUUID } from "node:crypto";

const base = process.env.TUNU_QA_BASE_URL || "http://localhost:3000";
assert(["localhost", "127.0.0.1"].includes(new URL(base).hostname), "Local infrastructure only");
assert(!/"remote"\s*:\s*true/.test(fs.readFileSync("wrangler.jsonc", "utf8")), "Remote bindings are configured; refusing");

const file = ".qa/dev-account.json";
fs.mkdirSync(".qa", { recursive: true });
const saved = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : null;
const account = saved ?? { email: "dev@example.test", password: "Dev-" + randomUUID() + "!", name: "Dev Tester" };
let cookie = "";

async function api(endpoint, { method = "GET", body, ok = [200] } = {}) {
  const isForm = body instanceof FormData;
  const response = await fetch(base + endpoint, {
    method,
    signal: AbortSignal.timeout(60000),
    headers: { "X-TUNU-Client": "native", Origin: base, Cookie: cookie, ...(body && !isForm ? { "Content-Type": "application/json" } : {}) },
    body: isForm ? body : body === undefined ? undefined : JSON.stringify(body),
  });
  const result = await response.json().catch(() => null);
  const cookies = response.headers.getSetCookie();
  if (cookies.length) cookie = cookies.map(value => value.split(";")[0]).join("; ");
  if (!ok.includes(response.status)) throw new Error(`${method} ${endpoint} -> ${response.status} ${JSON.stringify(result)}`);
  return { status: response.status, result };
}

const signIn = await api("/api/auth/sign-in/email", { method: "POST", body: { email: account.email, password: account.password }, ok: [200, 401] });
if (signIn.status === 401) {
  if (saved) throw new Error(`Saved password for ${account.email} was rejected. Delete ${file} and the user row, then rerun.`);
  await api("/api/auth/sign-up/email", { method: "POST", body: { name: account.name, email: account.email, password: account.password } });
  console.log("Created", account.email);
} else {
  console.log("Signed in as existing", account.email);
}
fs.writeFileSync(file, JSON.stringify(account, null, 2) + "\n");

const me = (await api("/api/v1/me")).result.data;
if (me.onboarding?.complete) {
  console.log("Onboarding already complete.");
} else {
  const config = (await api("/api/v1/onboarding/profile")).result.data.configuration;
  const answers = {
    displayName: "Dev", dateOfBirth: "1995-01-15", showZodiac: false, city: "Nairobi", countryCode: "KE", ...config.defaults,
    bio: "Local development account for checking the native app.",
    datingIntentions: [config.intentions[0][0]], relationshipStyles: [config.relationshipStyles[0][0]],
    orientation: config.orientations[0][0], showOrientation: false,
    interests: config.interestGroups.flatMap(([, options]) => options.map(([id]) => id)).slice(0, config.minInterests),
    prompts: config.prompts.slice(0, 2).map(([promptKey]) => ({ promptKey, answer: "Bookshops, walks and good conversation." })),
    drinking: config.drinking[0][0], smoking: config.smoking[0][0], activityLevel: config.activity[0][0], pets: [config.pets[0][0]],
    childrenStatus: config.children[0][0], familyPlans: config.familyPlans[0][0], languages: [config.languages[0][0]],
    datingPrivacy: config.datingPrivacy[0][0],
  };
  await api("/api/v1/onboarding/profile", { method: "POST", body: { stage: "basics", displayName: answers.displayName, dateOfBirth: answers.dateOfBirth } });
  const form = new FormData();
  form.append("visibility", "public");
  for (let i = 0; i < 2; i++) form.append("photos", new Blob([fs.readFileSync("public/marketing/step-profile.webp")], { type: "image/webp" }), `dev-${i}.webp`);
  await api("/api/v1/onboarding/photos", { method: "POST", body: form });
  const complete = (await api("/api/v1/onboarding/profile", { method: "POST", body: { ...answers, stage: "complete" } })).result;
  assert.equal(complete.data.current.onboarding.complete, true);
  console.log("Onboarding completed.");
}
console.log(`Ready. Credentials in ${file}`);
