import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
const base = process.env.TUNU_QA_BASE_URL || "http://localhost:3000";
assert(["localhost", "127.0.0.1"].includes(new URL(base).hostname), "Local infrastructure only");
assert(!/"remote"\s*:\s*true/.test(fs.readFileSync("wrangler.jsonc", "utf8")));
const dir = ".wrangler/state/v3/d1/miniflare-D1DatabaseObject/";
const db = new DatabaseSync(dir + fs.readdirSync(dir).find(file => file.endsWith(".sqlite") && file !== "metadata.sqlite"));
db.exec("PRAGMA foreign_keys = ON");
const accounts = [];
const password = "Local-Meet-QA-" + randomUUID() + "!";
const stamp = Date.now();
async function api(account, endpoint, { method = "GET", body, status = 200, headers = {} } = {}) {
  console.log(method + " " + endpoint);
  const response = await fetch(base + endpoint, { method, signal: AbortSignal.timeout(60000), headers: { "X-TUNU-Client": "native", Cookie: account?.cookie || "", ...(body && !(body instanceof FormData) ? { "Content-Type": "application/json" } : {}), ...headers }, body: body instanceof FormData ? body : body === undefined ? undefined : JSON.stringify(body) });
  const result = await response.json();
  assert.equal(response.status, status, endpoint + ": " + JSON.stringify(result));
  const cookies = response.headers.getSetCookie();
  if (account && cookies.length) account.cookie = cookies.map(value => value.split(";")[0]).join("; ");
  return result;
}
async function create(name, completed = true, visibility = "public") {
  const account = { email: `native-meet-${name.toLowerCase().replaceAll(" ", "-")}-${stamp}@example.test`, password, name, cookie: "" };
  const signup = await api(account, "/api/auth/sign-up/email", { method: "POST", headers: { Origin: base }, body: { name, email: account.email, password } });
  account.id = signup.user.id; accounts.push(account);
  const config = (await api(account, "/api/v1/onboarding/profile")).data.configuration;
  const answers = { displayName: name, dateOfBirth: "1995-01-15", showZodiac: false, city: "Nairobi", countryCode: "KE", ...config.defaults,
    bio: "I love bookshops, hiking and thoughtful conversations. Local Android discovery QA.", datingIntentions: [config.intentions[0][0]],
    relationshipStyles: [config.relationshipStyles[0][0]], orientation: config.orientations[0][0], showOrientation: false,
    interests: config.interestGroups.flatMap(([, options]) => options.map(([id]) => id)).slice(0, config.minInterests),
    prompts: config.prompts.slice(0, 2).map(([promptKey]) => ({ promptKey, answer: "Bookshops, walks and good conversation." })),
    drinking: config.drinking[0][0], smoking: config.smoking[0][0], activityLevel: config.activity[0][0], pets: [config.pets[0][0]],
    childrenStatus: config.children[0][0], familyPlans: config.familyPlans[0][0], languages: [config.languages[0][0]], datingPrivacy: config.datingPrivacy[0][0] };
  await api(account, "/api/v1/onboarding/profile", { method: "POST", body: { stage: "basics", displayName: name, dateOfBirth: answers.dateOfBirth } });
  if (!completed) return account;
  const form = new FormData(); form.append("visibility", visibility);
  for (let i = 0; i < 2; i++) form.append("photos", new Blob([fs.readFileSync("public/marketing/step-profile.webp")], { type: "image/webp" }), `qa-${i}.webp`);
  const photos = await api(account, "/api/v1/onboarding/photos", { method: "POST", body: form });
  account.photos = photos.data.current.profile.photos;
  const complete = await api(account, "/api/v1/onboarding/profile", { method: "POST", body: { ...answers, stage: "complete" } });
  assert.equal(complete.data.current.onboarding.complete, true);
  return account;
}
try {
  await api(null, "/api/v1/meet", { status: 401 });
  const a = await create("Meet QA A");
  const c = await create("Meet QA C");
  const b = await create("Meet QA B", true, "after_match");
  const incomplete = await create("Meet QA Incomplete", false);
  if (process.env.TUNU_QA_KEEP === "1") fs.writeFileSync(path.join(os.tmpdir(), "tunu-meet-qa.json"), JSON.stringify({ meetEmail: a.email, meetPassword: a.password, meetName: a.name, memberId: b.id, memberName: b.name, accounts }));
  db.prepare("UPDATE profile_photos SET visibility='approval_required' WHERE id=?").run(b.photos[1].id);
  await api(incomplete, "/api/v1/meet", { status: 403 });
  const feed = (await api(a, "/api/v1/meet")).data;
  assert.ok(feed.members.some(member => member.id === b.id));
  assert.ok(feed.members.every(member => member.id !== a.id && member.id !== incomplete.id));
  const memberPath = "/api/v1/members/" + b.id;
  let member = (await api(a, memberPath)).data.member;
  assert.equal(member.photos[0].url, null); assert.equal(member.photos[1].url, null);
  assert.equal(member.orientation, null); assert.equal(member.zodiac, null);
  for (const privateField of ['email','dateOfBirth','latitude','longitude','structured','status','datingPrivacy']) assert.equal(privateField in member, false);
  await api(a, memberPath + "/photos/" + b.photos[0].id, { status: 404 });
  for (const endpoint of ["/api/v1/meet?limit=0", "/api/v1/meet?limit=abc", "/api/v1/meet?cursor=bad", "/api/v1/meet?limit=1&limit=2"]) await api(a, endpoint, { status: 400 });
  await api(a, "/api/v1/members/" + a.id + "/interest", { method: "POST", body: {}, status: 400 });
  await api(a, memberPath + "/interest", { method: "POST", body: { senderId: c.id }, status: 400 });
  await api(a, memberPath + "/interest", { method: "POST", body: {}, status: 403, headers: { Origin: "https://attacker.example", "Sec-Fetch-Site": "cross-site" } });
  console.log("PASS real local completed A/B profiles, self/incomplete exclusion, private DTO/photos, malformed requests and CSRF");
  for (const direction of [[a.id,b.id],[b.id,a.id]]) {
    db.prepare("INSERT INTO blocks(blocker_id,blocked_id) VALUES(?,?)").run(...direction);
    await api(a, memberPath, { status: 404 });
    await api(a, memberPath + "/interest", { method: "POST", body: {}, status: 404 });
    assert.equal((await api(a,"/api/v1/meet")).data.members.some(member => member.id === b.id), false);
    db.prepare("DELETE FROM blocks WHERE blocker_id=? AND blocked_id=?").run(...direction);
  }
  for (const status of ["paused","under_review","suspended","banned","deleted"]) {
    db.prepare("UPDATE users SET status=? WHERE id=?").run(status,b.id);
    await api(a,memberPath,{ status:404 });
  }
  db.prepare("UPDATE users SET status='active' WHERE id=?").run(b.id);
  db.prepare("UPDATE profiles SET is_discoverable=0 WHERE user_id=?").run(b.id);
  await api(a,memberPath,{ status:404 });
  db.prepare("UPDATE profiles SET is_discoverable=1 WHERE user_id=?").run(b.id);
  console.log("PASS local HTTP bidirectional blocks, hidden and inactive account restrictions");
  let result = await api(c, memberPath + "/interest", { method:"POST",body:{} });
  assert.equal(result.data.member.interest,"sent");
  assert.equal((await api(c,memberPath)).data.member.interest,"sent");
  assert.equal((await api(c,memberPath+"/interest",{method:"POST",body:{}})).data.alreadyInterested,true);
  assert.equal((await api(c,"/api/v1/meet")).data.members.some(member=>member.id===b.id),false);
  await api(b,"/api/v1/members/"+c.id+"/interest",{method:"POST",body:{}});
  member = (await api(c,memberPath)).data.member;
  assert.equal(member.interest,"matched"); assert.ok(member.photos[0].url); assert.equal(member.photos[1].url,null);
  let photo = await fetch(base+member.photos[0].url,{headers:{Cookie:c.cookie}}); assert.equal(photo.status,200); assert.match(photo.headers.get("content-type"),/webp/);
  await api(c,memberPath+"/photos/"+b.photos[1].id,{status:404});
  db.prepare("INSERT INTO photo_access(owner_user_id,viewer_user_id) VALUES(?,?)").run(b.id,c.id);
  member=(await api(c,memberPath)).data.member; assert.ok(member.photos[1].url);
  photo=await fetch(base+member.photos[1].url,{headers:{Cookie:c.cookie}}); assert.equal(photo.status,200);
  db.prepare("UPDATE photo_access SET revoked_at=unixepoch() WHERE owner_user_id=? AND viewer_user_id=?").run(b.id,c.id);
  assert.equal((await api(c,memberPath)).data.member.photos[1].url,null);
  await api(c,memberPath+"/photos/"+b.photos[1].id,{status:404});
  console.log("PASS actual interest persistence/duplicate, reciprocal match and local R2 match/approval/revocation enforcement");
  const one=(await api(a,"/api/v1/meet?limit=1")).data;
  if(one.nextCursor) { const next=(await api(a,"/api/v1/meet?limit=1&cursor="+encodeURIComponent(one.nextCursor))).data; assert.notEqual(next.members[0]?.id,one.members[0].id); }
  assert.equal((await api(a,"/api/v1/me")).data.onboarding.complete,true);
  if(process.env.TUNU_QA_KEEP === "1") {
    const credentialsPath=path.join(os.tmpdir(),"tunu-meet-qa.json");
    fs.writeFileSync(credentialsPath,JSON.stringify({ meetEmail:a.email,meetPassword:a.password,meetName:a.name,memberId:b.id,memberName:b.name,accounts }));
    console.log("Local Android QA accounts retained; credentials saved outside repositories in OS temp.");
  }
  console.log("MEET LOCAL API QA COMPLETE");
} finally {
  if(process.env.TUNU_QA_KEEP !== "1") for(const account of accounts) db.prepare("DELETE FROM users WHERE id=?").run(account.id);
  db.close();
}
