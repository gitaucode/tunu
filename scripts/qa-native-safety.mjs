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
const memberPath = "/api/v1/members/" + b.id;
const mode = process.argv[2] || "verify-report";
try {
  // Refresh only these disposable local sessions, never print cookies or passwords.
  for (const account of [a,b]) {
    await api(account, "/api/auth/sign-in/email", { method:"POST", headers:{Origin:base}, body:{email:account.email,password:account.password} });
    const current=(await api(account,"/api/v1/me")).data;assert.equal(current.user.id,account.id);assert.equal(current.onboarding.complete,true);
  }
  if (mode === "prepare" || mode === "reset") {
    db.prepare("DELETE FROM blocks WHERE (blocker_id=? AND blocked_id=?) OR (blocker_id=? AND blocked_id=?)").run(a.id,b.id,b.id,a.id);
    db.prepare("DELETE FROM reports WHERE reporter_id=? AND reported_user_id=?").run(a.id,b.id);
    db.prepare("DELETE FROM likes WHERE sender_id=? AND recipient_id=?").run(a.id,b.id);
    if (mode === "prepare") {
      db.prepare("DELETE FROM matches WHERE (user_a_id=? AND user_b_id=?) OR (user_a_id=? AND user_b_id=?)").run(a.id,b.id,b.id,a.id);
      db.prepare("DELETE FROM photo_access WHERE (owner_user_id=? AND viewer_user_id=?) OR (owner_user_id=? AND viewer_user_id=?)").run(a.id,b.id,b.id,a.id);
    }
    assert.ok((await api(a,"/api/v1/meet")).data.members.some(member=>member.id===b.id));
    await api(a,memberPath);
    console.log("PASS disposable pair reset; A sees B in Meet and can open the profile");
  } else if (mode === "verify-block") {
    assert.equal(db.prepare("SELECT COUNT(*) n FROM blocks WHERE blocker_id=? AND blocked_id=?").get(a.id,b.id).n,1);
    assert.equal(db.prepare("SELECT COUNT(*) n FROM likes WHERE sender_id=? AND recipient_id=?").get(a.id,b.id).n,1);
    await api(a,memberPath,{status:404});
    await api(b,"/api/v1/members/"+a.id,{status:404});
    for(const [viewer,target] of [[a,b],[b,a]]) assert.equal((await api(viewer,"/api/v1/meet")).data.members.some(member=>member.id===target.id),false);
    const result=await api(a,memberPath+"/block",{method:"POST",body:{}});assert.equal(result.data.blocked,true);assert.equal(result.data.unavailable,true);
    assert.equal(db.prepare("SELECT COUNT(*) n FROM blocks WHERE blocker_id=? AND blocked_id=?").get(a.id,b.id).n,1);
    assert.equal(db.prepare("SELECT COUNT(*) n FROM matches WHERE unmatched_at IS NULL AND ((user_a_id=? AND user_b_id=?) OR (user_a_id=? AND user_b_id=?))").get(a.id,b.id,b.id,a.id).n,0);
    assert.equal(db.prepare("SELECT COUNT(*) n FROM photo_access WHERE revoked_at IS NULL AND ((owner_user_id=? AND viewer_user_id=?) OR (owner_user_id=? AND viewer_user_id=?))").get(a.id,b.id,b.id,a.id).n,0);
    await api(a,memberPath+"/photos/"+b.photos[0].id,{status:404});
    console.log("PASS real local block persistence, duplicate canonical result, bidirectional exclusion/detail denial, preserved interest and match/photo consequences");
  } else if (mode === "verify-report") {
    const row=db.prepare("SELECT * FROM reports WHERE reporter_id=? AND reported_user_id=? ORDER BY created_at DESC LIMIT 1").get(a.id,b.id);assert(row);assert.equal(db.prepare("SELECT COUNT(*) n FROM reports WHERE reporter_id=? AND reported_user_id=?").get(a.id,b.id).n,1);assert.equal(row.status,"open");assert.equal(row.category,"harassment");
    await api(a,memberPath,{status:404});
    assert.equal((await api(a,"/api/v1/meet")).data.members.some(member=>member.id===b.id),false);
    await api(b,"/api/v1/members/"+a.id);
    if(row.id.startsWith("native-report-"+a.id+"-")) {
      const requestId=row.id.slice(("native-report-"+a.id+"-").length);
      const result=await api(a,memberPath+"/report",{method:"POST",body:{category:row.category,details:row.details||"",requestId}});assert.equal(result.data.reported,true);
      assert.equal(db.prepare("SELECT COUNT(*) n FROM reports WHERE id=?").get(row.id).n,1);
    }
    await api(a,memberPath+"/photos/"+b.photos[0].id,{status:404});
    await api(null,memberPath+"/report",{method:"POST",body:{},status:401});
    await api(a,"/api/v1/members/"+a.id+"/block",{method:"POST",body:{},status:400});
    await api(a,"/api/v1/members/"+a.id+"/report",{method:"POST",body:{category:"other",requestId:randomUUID()},status:400});
    for (const body of [null,[],{reporterId:b.id},{category:"invented",requestId:randomUUID()}]) await api(a,memberPath+"/report",{method:"POST",body,status:400});
    console.log("PASS real native report row/reason/open state, safe retry, reporter exclusion, reverse access, photo denial, auth/self/malformed checks");
  } else throw new Error("Use prepare, verify-block, reset or verify-report.");
} finally { db.close(); }
