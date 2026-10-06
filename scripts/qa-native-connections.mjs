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
async function api(account, endpoint, { method = "GET", body, status = 200, headers = {} } = {}) {
  console.log(method + " " + endpoint);
  const response = await fetch(base + endpoint, { method, signal: AbortSignal.timeout(60000), headers: { "X-TUNU-Client": "native", Cookie: account?.cookie || "", ...(body && !(body instanceof FormData) ? { "Content-Type": "application/json" } : {}), ...headers }, body: body instanceof FormData ? body : body === undefined ? undefined : JSON.stringify(body) });
  const result = await response.json();
  assert.equal(response.status, status, endpoint + ": unexpected HTTP status");
  const cookies = response.headers.getSetCookie();
  if (account && cookies.length) account.cookie = cookies.map(value => value.split(";")[0]).join("; ");
  return result;
}
const credentialsPath = process.env.TUNU_QA_CREDENTIALS_PATH || path.join(os.tmpdir(), "tunu-meet-qa.json");
const fixture = JSON.parse(fs.readFileSync(credentialsPath, "utf8"));
const a = fixture.accounts.find(account => account.name === "Meet QA A");
const b = fixture.accounts.find(account => account.name === "Meet QA B");
assert(a && b && a.id !== b.id, "Disposable completed A/B fixtures are required. Create them with test:meet:local and TUNU_QA_KEEP=1 first.");
assert([a,b].every(account => /^native-meet-meet-qa-[ab]-\d+@example\.test$/.test(account.email)), "Only generated disposable Meet QA accounts may be reset");
const mode=process.argv[2]||'verify-match';
const pair=[a.id,b.id,b.id,a.id];
const entries=async(account,kind)=> (await api(account,kind==='matches'?'/api/v1/matches':'/api/v1/interests/'+kind)).data;
try {
 for(const account of [a,b]){await api(account,'/api/auth/sign-in/email',{method:'POST',headers:{Origin:base},body:{email:account.email,password:account.password}});const current=(await api(account,'/api/v1/me')).data;assert.equal(current.user.id,account.id);assert.equal(current.onboarding.complete,true);}
 if(mode==='prepare'){
  db.prepare('DELETE FROM blocks WHERE (blocker_id=? AND blocked_id=?) OR (blocker_id=? AND blocked_id=?)').run(...pair);
  db.prepare('DELETE FROM reports WHERE (reporter_id=? AND reported_user_id=?) OR (reporter_id=? AND reported_user_id=?)').run(...pair);
  db.prepare('DELETE FROM matches WHERE (user_a_id=? AND user_b_id=?) OR (user_a_id=? AND user_b_id=?)').run(...pair);
  db.prepare('DELETE FROM likes WHERE (sender_id=? AND recipient_id=?) OR (sender_id=? AND recipient_id=?)').run(...pair);
  db.prepare('DELETE FROM photo_access WHERE (owner_user_id=? AND viewer_user_id=?) OR (owner_user_id=? AND viewer_user_id=?)').run(...pair);
  db.prepare('DELETE FROM tunu_plus_entitlements WHERE user_id=?').run(b.id);
  db.prepare("UPDATE profile_photos SET visibility='after_match' WHERE user_id=? AND is_primary=1").run(b.id);
  db.prepare("UPDATE profile_photos SET visibility='approval_required' WHERE user_id=? AND is_primary=0").run(b.id);
  assert((await api(a,'/api/v1/meet')).data.members.some(m=>m.id===b.id));
  console.log('PASS reset only disposable A/B relationship and B entitlement; private uploaded R2 photos retained');
 } else if(mode==='verify-sent'){
  const sent=await entries(a,'sent');const entry=sent.entries.find(e=>e.member.id===b.id);assert(entry);assert.equal(entry.member.interest,'sent');assert.equal(entry.member.photos[0].url,null);
  const received=await entries(b,'received');assert.equal(received.gated,true);assert(received.counts.received>=1);assert.equal(received.entries.length,0);assert.equal(received.nextCursor,null);
  assert.equal(JSON.stringify(received).includes(a.id),false);assert.equal(JSON.stringify(sent).includes('r2_key'),false);
  await api(a,'/api/v1/members/'+b.id+'/photos/'+b.photos[0].id,{status:404});
  console.log('PASS actual A sent/B count-only gate and locked-photo API denial');
 } else if(mode==='plus'){
  db.prepare("INSERT INTO tunu_plus_entitlements(user_id,plus_until,last_source) VALUES(?,unixepoch()+86400,'admin') ON CONFLICT(user_id) DO UPDATE SET plus_until=excluded.plus_until,last_source=excluded.last_source").run(b.id);
  const received=await entries(b,'received');assert.equal(received.gated,false);assert(received.entries.some(e=>e.member.id===a.id));
  console.log('PASS disposable B local TUNU+ entitlement reveals real received A profile');
 } else if(mode==='verify-match'){
  for(const [viewer,target] of [[a,b],[b,a]]){
   const matches=await entries(viewer,'matches');const entry=matches.entries.find(e=>e.member.id===target.id);assert(entry);assert.equal(entry.member.interest,'matched');
   assert.equal((await entries(viewer,'sent')).entries.some(e=>e.member.id===target.id),false);
   assert.equal((await entries(viewer,'received')).entries.some(e=>e.member.id===target.id),false);
   assert.equal((await api(viewer,'/api/v1/members/'+target.id)).data.member.interest,'matched');
  }
  const member=(await api(a,'/api/v1/members/'+b.id)).data.member;assert.equal(member.photos[0].locked,false);assert.equal(member.photos[1].url,null);
  const response=await fetch(base+'/api/v1/members/'+b.id+'/photos/'+b.photos[0].id,{headers:{Cookie:a.cookie},signal:AbortSignal.timeout(60000)});assert.equal(response.status,200);assert((await response.arrayBuffer()).byteLength>0);
  await api(a,'/api/v1/members/'+b.id+'/photos/'+b.photos[1].id,{status:404});
  assert.equal(db.prepare('SELECT COUNT(*) n FROM matches WHERE unmatched_at IS NULL AND ((user_a_id=? AND user_b_id=?) OR (user_a_id=? AND user_b_id=?))').get(...pair).n,1);
  console.log('PASS actual reciprocal match for both accounts, pending cleanup, canonical profile and authenticated local R2 privacy');
 } else if(mode==='verify-report'||mode==='verify-block'){
  assert.equal((await entries(a,'matches')).entries.some(e=>e.member.id===b.id),false);await api(a,'/api/v1/members/'+b.id,{status:404});
  if(mode==='verify-block'){assert.equal((await entries(b,'matches')).entries.some(e=>e.member.id===a.id),false);await api(b,'/api/v1/members/'+a.id,{status:404});}
  else assert((await entries(b,'matches')).entries.some(e=>e.member.id===a.id));
  console.log('PASS persisted '+mode+' connections cleanup and relationship profile denial');
 } else throw Error('Use prepare, verify-sent, plus, verify-match, verify-report or verify-block');
 fs.writeFileSync(credentialsPath,JSON.stringify(fixture));
} finally{db.close();}
