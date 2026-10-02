const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { DatabaseSync } = require('node:sqlite');
const { transformSync } = require('esbuild');
const db = new DatabaseSync(':memory:');
for (const file of fs.readdirSync('migrations').filter(file => file.endsWith('.sql')).sort()) db.exec(fs.readFileSync('migrations/' + file, 'utf8'));
const env = { DB: { async batch(statements) { db.exec("BEGIN"); try { const result=[]; for(const statement of statements) result.push(await statement.run()); db.exec("COMMIT"); return result; } catch(error) { db.exec("ROLLBACK"); throw error; } }, prepare(sql) { let values = []; return {
  bind(...args) { values = args; return this; },
  async first() { return db.prepare(sql).get(...values) || null; },
  async all() { return { results: db.prepare(sql).all(...values) }; },
  async run() { return { meta: db.prepare(sql).run(...values) }; },
}; } }, PROFILE_PHOTOS: {} };
const cache = {};
const overrides = {
  'next/server': { NextResponse: { json: (body, init) => Response.json(body, init) } },
  '@/lib/analytics': { tryTrackEvent: async () => {} },
  '@/lib/notifications': { tryCreateNotification: async () => {} },
};
let session = null;
overrides['@/lib/auth'] = { getAuth: async () => ({ api: { getSession: async () => session } }) };
overrides['@/lib/cloudflare'] = { getCloudflareEnv: async () => env };
function load(file) {
  if (cache[file]) return cache[file];
  const module = { exports: {} };
  const source = transformSync(fs.readFileSync(file, 'utf8'), { loader: 'ts', format: 'cjs', target: 'es2022' }).code;
  vm.runInNewContext(source, { module, exports: module.exports, require(name) {
    if (overrides[name]) return overrides[name];
    if (name.startsWith('@/')) return load('src/' + name.slice(2) + '.ts');
    return require(name);
  }, Response, Headers, Request, URL, crypto, console, Date, Set, Map, atob, btoa });
  return cache[file] = module.exports;
}
function account(id, completed = true, status = 'active') {
  db.prepare('INSERT INTO users(id,email,status) VALUES(?,?,?)').run(id, id + '@example.test', status);
  db.prepare('INSERT INTO "user"(id,name,email,"emailVerified","createdAt","updatedAt") VALUES(?,?,?,1,0,0)').run(id, id, id + '@example.test');
  db.prepare("INSERT INTO profiles(user_id,display_name,date_of_birth,city,country_code,bio,profile_completed_at) VALUES(?,?,'1995-01-15','Nairobi','KE','Thoughtful local SQL regression profile.',?)").run(id, id, completed ? 1 : null);
  db.prepare("INSERT INTO profile_attributes(user_id,orientation,show_orientation,zodiac_sign,show_zodiac) VALUES(?,'lesbian',0,'capricorn',0)").run(id);
  db.prepare('INSERT INTO dating_preferences(user_id) VALUES(?)').run(id);
}
async function main() {
  const safety=load('src/lib/services/safety.ts'), meet=load('src/lib/services/native-meet.ts');
  account('a'); account('b'); account('c');
  for(const status of ['suspended','banned','deleted']) account(status,true,status);
  const call=(viewer,target,action='block',extra={})=>safety.performSafetyAction(env,viewer,{targetUserId:target,action,...extra});
  for(const action of ['block','report']) assert.equal((await call('a','a',action,{category:'other'})).status,400);
  for(const input of [null,[],{}, {targetUserId:'b',action:'block',viewerId:'c'}, {targetUserId:'b',action:'report',category:'other',details:'x'.repeat(1001)}]) assert.equal((await safety.performSafetyAction(env,'a',input)).status,400);
  assert.equal((await call('a','missing')).status,404);
  for(const status of ['suspended','banned','deleted','missing']) assert.equal((await call(status,'b')).status,403);
  db.prepare("INSERT INTO likes(sender_id,recipient_id) VALUES('a','b')").run();
  db.prepare("INSERT INTO matches(id,user_a_id,user_b_id) VALUES('match','a','b')").run();
  db.prepare("INSERT INTO photo_access(owner_user_id,viewer_user_id) VALUES('b','a'),('a','b')").run();
  const blocked=await(await call('a','b')).json(); assert.equal(blocked.blocked,true); assert.equal(blocked.unavailable,true);
  assert.equal((await call('a','b')).status,200); assert.equal(db.prepare('SELECT COUNT(*) n FROM blocks').get().n,1);
  assert.ok(db.prepare("SELECT unmatched_at FROM matches WHERE id='match'").get().unmatched_at);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM photo_access WHERE revoked_at IS NULL').get().n,0);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM likes').get().n,1);
  for(const [viewer,target] of [['a','b'],['b','a']]) { await assert.rejects(meet.getNativeMember(env,viewer,target),e=>e.status===404); assert.equal((await meet.getNativeMeet(env,viewer,null,20)).members.some(m=>m.id===target),false); }
  console.log('PASS block/self/restriction/malformed requests, duplicate block, bidirectional discovery/detail exclusions, ended match/revoked approvals and preserved interest');
  db.prepare("DELETE FROM blocks").run(); db.prepare("UPDATE matches SET unmatched_at=NULL").run(); db.prepare("UPDATE photo_access SET revoked_at=NULL").run();
  const requestId=crypto.randomUUID();
  const report=()=>call('a','b','report',{category:'harassment',details:'  A concern  ',requestId});
  assert.equal((await report()).status,200); assert.equal((await report()).status,200);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM reports').get().n,1);
  const row=db.prepare('SELECT * FROM reports').get(); assert.equal(row.category,'harassment');assert.equal(row.details,'A concern');assert.equal(row.status,'open');
  assert.equal((await call('a','b','report',{category:'spam',requestId})).status,409);
  assert.equal((await call('a','b','report',{category:'invented'})).status,400);
  assert.equal(db.prepare('SELECT unmatched_at FROM matches').get().unmatched_at,null);assert.equal(db.prepare('SELECT COUNT(*) n FROM photo_access WHERE revoked_at IS NULL').get().n,2);
  await assert.rejects(meet.getNativeMember(env,'a','b'),e=>e.status===404);
  assert.equal((await meet.getNativeMeet(env,'a',null,20)).members.some(m=>m.id==='b'),false);
  assert.equal((await meet.getNativeMember(env,'b','a')).id,'a');
  for(let i=0;i<2;i++) assert.equal((await call('a','b','report',{category:'other'})).status,200);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM reports').get().n,3);
  console.log('PASS report categories/details/open state, idempotent retry/payload conflict, distinct web reports, reporter-only exclusion and unchanged match/approval');
  account('d');account('e');
  db.prepare("INSERT INTO matches(id,user_a_id,user_b_id) VALUES('unmatch','d','e')").run();
  db.prepare("INSERT INTO photo_access(owner_user_id,viewer_user_id) VALUES('d','e')").run();
  assert.equal((await call('d','e','unmatch')).status,200);assert.equal((await call('d','e','unmatch')).status,404);
  assert.ok(db.prepare("SELECT revoked_at FROM photo_access WHERE owner_user_id='d'").get().revoked_at);
  assert.equal((await call('a','suspended','report',{category:'other'})).status,200);
  console.log('PASS retained web unmatch behavior and reporting an existing inactive target');
  const blockRoute=load('src/app/api/v1/members/[id]/block/route.ts'),reportRoute=load('src/app/api/v1/members/[id]/report/route.ts'),config=load('src/app/api/v1/safety/route.ts');
  const context={params:Promise.resolve({id:'c'})};
  const request=(body)=>new Request('http://localhost/api/v1/members/c/block',{method:'POST',headers:{'X-TUNU-Client':'native'},body:JSON.stringify(body)});
  for(const route of [blockRoute,reportRoute]) assert.equal((await route.POST(request({}),context)).status,401);
  assert.equal((await config.GET(new Request('http://localhost/api/v1/safety'))).status,401);
  session={user:{id:'a'}};
  for(const body of [null,[],{viewerId:'b'}]) assert.equal((await blockRoute.POST(request(body),context)).status,400);
  assert.equal((await reportRoute.POST(request({category:'other'}),context)).status,400);
  assert.equal((await blockRoute.POST(new Request('http://localhost/api/v1/members/c/block',{method:'POST',headers:{Origin:'https://attacker.example','Sec-Fetch-Site':'cross-site'},body:'{}'}),context)).status,403);
  assert.equal((await blockRoute.POST(request({}),context)).status,200);
  const options=(await(await config.GET(new Request('http://localhost/api/v1/safety'))).json()).data;assert.equal(options.reasons.length,6);assert.equal(options.maxDetails,1000);assert.match(options.requestId,/^[a-f0-9-]{36}$/);
  const reportBody={category:'other',details:'route report',requestId:crypto.randomUUID()};
  for(let i=0;i<2;i++) {const response=await reportRoute.POST(request(reportBody),context);assert.equal(response.status,200);const data=(await response.json()).data;assert.equal(data.reported,true);assert.equal(data.memberId,'c');}
  assert.equal(db.prepare("SELECT COUNT(*) n FROM reports WHERE reported_user_id='c'").get().n,1);
  for(const target of ['a','missing']) {
    const targetContext={params:Promise.resolve({id:target})};const status=target==='a'?400:404;
    assert.equal((await blockRoute.POST(request({}),targetContext)).status,status);
    assert.equal((await reportRoute.POST(request(reportBody),targetContext)).status,status);
  }
  for(const status of ['suspended','banned','deleted']) {session={user:{id:status}};assert.equal((await blockRoute.POST(request({}),context)).status,403);assert.equal((await reportRoute.POST(request(reportBody),context)).status,403);}
  const legacy=load('src/app/api/safety/route.ts');
  session={user:{id:'suspended'}};assert.equal((await legacy.POST(request({targetUserId:'b',action:'block'}))).status,403);
  console.log('PASS native routes auth/session identity/CSRF/strict bodies and server-provided reasons/retry key; shared web restriction check');
  db.close();
}
main().catch(error=>{console.error(error);process.exitCode=1;});
