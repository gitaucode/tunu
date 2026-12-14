const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { DatabaseSync } = require('node:sqlite');
const { transformSync } = require('esbuild');
const db = new DatabaseSync(':memory:');
for (const file of fs.readdirSync('migrations').filter(file => file.endsWith('.sql')).sort()) db.exec(fs.readFileSync('migrations/' + file, 'utf8'));
let accessProbe=null;
const env = { DB: { prepare(sql) { let values = []; return {
  bind(...args) { values = args; return this; },
  async first() {
    if(accessProbe && (sql.includes('SELECT u.status, p.profile_completed_at') || sql.includes('SELECT 1 FROM eligible p WHERE p.user_id=?'))) {
      accessProbe.started.push(sql.includes('SELECT u.status')?'viewer':'connection');
      await accessProbe.wait;
    }
    return db.prepare(sql).get(...values) || null;
  },
  async all() { return { results: db.prepare(sql).all(...values) }; },
  async run() { return { meta: db.prepare(sql).run(...values) }; },
}; } }, PROFILE_PHOTOS: {} };
const cache = {};
let byteCacheEnabled=false, byteCacheLookups=0;
const byteEntries=new Map(), byteTasks=[];
const byteCaches={async open(name){
  assert.equal(name,'tunu-authorized-photo-bytes-v1');if(!byteCacheEnabled)throw Error('disabled test cache');
  return{async match(key){byteCacheLookups++;return byteEntries.get(key.url)?.clone();},async put(key,response){const bytes=await response.arrayBuffer();byteEntries.set(key.url,new Response(bytes,{headers:response.headers}));}};
}};
const overrides = {
  'next/server': { NextResponse: { json: (body, init) => Response.json(body, init) } },
  '@/lib/analytics': { tryTrackEvent: async () => {} },
  '@/lib/notifications': { tryCreateNotification: async () => {} },
};
let session = null;
overrides['@/lib/auth'] = { getAuth: async () => ({ api: { getSession: async () => session } }) };
overrides['@/lib/cloudflare'] = { getCloudflareEnv: async () => env };
overrides['@opennextjs/cloudflare']={getCloudflareContext:async()=>({ctx:{waitUntil:task=>byteTasks.push(task)}})};
function load(file) {
  if (cache[file]) return cache[file];
  const module = { exports: {} };
  const source = transformSync(fs.readFileSync(file, 'utf8'), { loader: 'ts', format: 'cjs', target: 'es2022' }).code;
  vm.runInNewContext(source, { module, exports: module.exports, require(name) {
    if (overrides[name]) return overrides[name];
    if (name.startsWith('@/')) return load('src/' + name.slice(2) + '.ts');
    return require(name);
  }, Response, Headers, Request, URL, crypto, console, Date, Set, Map, atob, btoa, performance, TextEncoder, caches:byteCaches });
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
  const meet = load('src/lib/services/native-meet.ts');
  const action = load('src/lib/services/discovery-action.ts');
  const photo = load('src/lib/services/photo-access.ts');
  account('viewer'); account('one'); account('two'); account('incomplete', false); account('blocked'); account('reported'); account('hidden'); account('seeded'); account('incognito');
  for (const status of ['paused', 'under_review', 'suspended', 'banned', 'deleted']) account(status, true, status);
  db.prepare("UPDATE profiles SET is_discoverable=0 WHERE user_id='hidden'").run();
  db.prepare("UPDATE profiles SET is_seeded=1 WHERE user_id='seeded'").run();
  db.prepare("INSERT INTO blocks(blocker_id,blocked_id) VALUES('blocked','viewer')").run();
  db.prepare("INSERT INTO reports(id,reporter_id,reported_user_id,category) VALUES('report','viewer','reported','other')").run();
  db.prepare("INSERT INTO user_settings(user_id,incognito_mode) VALUES('incognito',1)").run();
  db.prepare("INSERT INTO tunu_plus_entitlements(user_id,plus_until,last_source) VALUES('incognito',unixepoch()+86400,'admin')").run();
  let page = await meet.getNativeMeet(env, 'viewer', null, 1);
  assert.equal(page.members[0].id, 'one'); assert.ok(page.nextCursor);
  const next = await meet.getNativeMeet(env, 'viewer', page.nextCursor, 1);
  assert.equal(next.members[0].id, 'two'); assert.equal(next.nextCursor, null);
  assert.deepEqual(Array.from((await meet.getNativeMeet(env, 'viewer', null, 20)).members, m => m.id), ['one', 'two']);
  for (const id of ['viewer','incomplete','blocked','reported','hidden','seeded','incognito','paused','under_review','suspended','banned','deleted']) await assert.rejects(meet.getNativeMember(env,'viewer',id), e => e.status === 404);
  await assert.rejects(meet.getNativeMeet(env,'incomplete',null,10), e => e.code === 'ONBOARDING_REQUIRED');
  await assert.rejects(meet.getNativeMeet(env,'paused',null,10), e => e.code === 'ACCOUNT_RESTRICTED');
  console.log('PASS real SQL self/incomplete/hidden/seeded/reported/incognito/bidirectional block and all inactive status exclusions');
  db.prepare("DELETE FROM tunu_plus_entitlements WHERE user_id='incognito'").run();
  for(const id of ['incognito','one'])db.prepare("INSERT INTO google_play_subscriptions(purchase_token,user_id,account_id,product_id,base_plan_id,state,expires_at) VALUES(?,?,?,'tunu_plus','monthly','SUBSCRIPTION_STATE_ACTIVE',unixepoch()+86400)").run('play-'+id,id,'account-'+id);
  await assert.rejects(meet.getNativeMember(env,'viewer','incognito'),e=>e.status===404);
  assert.equal((await meet.getNativeMember(env,'viewer','one')).plus,true,'Google Play members receive the Plus badge');
  db.prepare("UPDATE google_play_subscriptions SET state='SUBSCRIPTION_STATE_EXPIRED',expires_at=0 WHERE user_id='one'").run();
  assert.equal((await meet.getNativeMember(env,'viewer','one')).plus,false,'Expired store access does not retain a Plus badge');
  db.prepare("DELETE FROM google_play_subscriptions WHERE user_id IN ('one','incognito')").run();
  db.prepare("INSERT INTO tunu_plus_entitlements(user_id,plus_until,last_source) VALUES('incognito',unixepoch()+86400,'admin')").run();
  console.log('PASS Google Play entitlements preserve Incognito profile exclusion and exact-expiry member badges');

  assert.throws(() => meet.decodeMeetCursor('bad','viewer'), e => e.code === 'CURSOR_INVALID');
  assert.throws(() => meet.decodeMeetCursor(page.nextCursor,'two'), e => e.code === 'CURSOR_INVALID');
  db.prepare("UPDATE profiles SET is_discoverable=0 WHERE user_id='one'").run();
  await assert.rejects(meet.getNativeMeet(env,'viewer',page.nextCursor,1), e => e.code === 'CURSOR_STALE');
  db.prepare("UPDATE profiles SET is_discoverable=1 WHERE user_id='one'").run();
  console.log('PASS deterministic pagination, invalid/cross-viewer cursor rejection and disappeared-anchor refresh');
  let releaseAccess;
  accessProbe={started:[],wait:new Promise(resolve=>{releaseAccess=resolve;})};
  const concurrentMember=meet.getNativeMember(env,'viewer','one');
  await Promise.resolve();
  const startedAccess=[...accessProbe.started].sort();
  releaseAccess();
  assert.deepEqual(startedAccess,['connection','viewer'],'Independent live access checks start together, before either completes');
  await concurrentMember;accessProbe=null;
  await assert.rejects(meet.getNativeMember(env,'incomplete','one'),e=>e.code==='ONBOARDING_REQUIRED');
  await assert.rejects(meet.getNativeMember(env,'paused','one'),e=>e.code==='ACCOUNT_RESTRICTED');
  console.log('PASS overlapping viewer/relationship reads preserve onboarding and restricted-account gates');
  for (const [index, visibility] of ['public','after_match','approval_required'].entries()) db.prepare('INSERT INTO profile_photos(id,user_id,r2_key,blurred_r2_key,visibility,position,is_primary) VALUES(?,?,?,?,?,?,?)').run('photo'+index,'one','original'+index,'private'+index,visibility,index,index===0?1:0);
  let member = await meet.getNativeMember(env,'viewer','one');
  assert.equal(member.photos[0].locked,false); assert.equal(member.photos[1].url,null); assert.equal(member.photos[2].url,null);
  assert.equal(member.photos[0].previewUrl,null);
  assert.equal(member.photos[2].previewUrl,'/api/v1/members/one/photos/photo2/preview');
  assert.equal(member.verified,false);
  db.prepare("UPDATE profiles SET is_verified=1 WHERE user_id='one'").run();
  assert.equal((await meet.getNativeMember(env,'viewer','one')).verified,true);
  db.prepare("UPDATE profiles SET is_verified=0 WHERE user_id='one'").run();
  for (const key of ['email','date_of_birth','latitude','longitude','dating_privacy','is_seeded','moderation_status']) assert.ok(!(key in member));
  assert.equal(member.orientation,null); assert.equal(member.zodiac,null);
  assert.equal(JSON.stringify(member).includes('original'),false);
  db.prepare("INSERT INTO matches(id,user_a_id,user_b_id) VALUES('match','one','viewer')").run();
  member = await meet.getNativeMember(env,'viewer','one'); assert.equal(member.photos[1].locked,false); assert.equal(member.photos[2].locked,true);
  db.prepare("INSERT INTO photo_access(owner_user_id,viewer_user_id) VALUES('one','viewer')").run();
  assert.equal((await meet.getNativeMember(env,'viewer','one')).photos[2].locked,false);
  db.prepare("UPDATE photo_access SET revoked_at=1 WHERE owner_user_id='one'").run();
  assert.equal((await meet.getNativeMember(env,'viewer','one')).photos[2].url,null);
  assert.equal(photo.canSeeOriginalPhoto('public',false,true,true,true),false);
  console.log('PASS photo match+approval+revocation rules and explicit public DTO without private fields/storage keys');
  assert.equal((await action.performDiscoveryAction(env,'viewer',{targetUserId:'viewer',action:'interest'})).status,400);
  assert.equal((await action.performDiscoveryAction(env,'viewer',{targetUserId:'blocked',action:'interest'})).status,404);
  assert.equal((await action.performDiscoveryAction(env,'suspended',{targetUserId:'two',action:'interest'})).status,403);
  const sent = await action.performDiscoveryAction(env,'viewer',{targetUserId:'two',action:'interest'}); assert.equal(sent.status,200);
  assert.equal((await meet.getNativeMember(env,'viewer','two')).interest,'sent');
  db.prepare("INSERT INTO app_settings(key,value) VALUES('product_free_daily_likes','1') ON CONFLICT(key) DO UPDATE SET value='1'").run();
  assert.equal((await action.performDiscoveryAction(env,'viewer',{targetUserId:'two',action:'interest'})).status,200);
  assert.equal((await action.performDiscoveryAction(env,'viewer',{targetUserId:'one',action:'interest'})).status,429);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM likes WHERE sender_id='viewer' AND recipient_id='two'").get().n,1);
  db.prepare("INSERT INTO tunu_plus_entitlements(user_id,plus_until,last_source) VALUES('viewer',unixepoch()+86400,'admin')").run();
  assert.equal((await action.performDiscoveryAction(env,'viewer',{targetUserId:'one',action:'interest'})).status,200);
  assert.equal((await action.performDiscoveryAction(env,'two',{targetUserId:'viewer',action:'interest'})).status,200);
  assert.equal((await meet.getNativeMember(env,'viewer','two')).interest,'matched');
  console.log('PASS authorized interest, self/block/restriction rejection, duplicate idempotency at quota, TUNU+ bypass and existing reciprocal match');
  db.prepare("UPDATE dating_preferences SET plus_verified_only=1 WHERE user_id='viewer'").run();
  assert.equal((await meet.getNativeMeet(env,'viewer',null,10)).members.length,0);
  db.prepare("DELETE FROM tunu_plus_entitlements WHERE user_id='viewer'").run();
  assert.equal((await meet.getNativeMember(env,'viewer','one')).id,'one');
  db.prepare("UPDATE dating_preferences SET min_age=40 WHERE user_id='viewer'").run();
  assert.equal((await meet.getNativeMember(env,'viewer','one')).id,'one'); // Existing connections survive discovery preference changes.
  await assert.rejects(meet.getNativeMember(env,'viewer','incognito'),e=>e.status===404);
  console.log('PASS active-only premium filters, ordinary discovery age preferences and preserved existing connections');
  db.prepare("UPDATE dating_preferences SET min_age=21,plus_verified_only=0 WHERE user_id='viewer'").run();
  db.prepare("UPDATE profiles SET latitude=-1.29,longitude=36.82 WHERE user_id='viewer'").run();
  db.prepare("UPDATE profiles SET latitude=0,longitude=40 WHERE user_id='one'").run();
  assert.equal((await meet.getNativeMember(env,'viewer','one')).id,'one'); // Existing connections survive discovery preference changes.
  assert.equal((await meet.getNativeMeet(env,'viewer',null,20)).members.some(member=>member.id==='one'),false);
  db.prepare("UPDATE profiles SET latitude=NULL,longitude=NULL WHERE user_id='one'").run();
  assert.equal((await meet.getNativeMember(env,'viewer','one')).distance,null);
  db.prepare("UPDATE profile_photos SET visibility='after_match' WHERE id='photo0'").run();
  db.prepare("UPDATE dating_preferences SET show_private_photo_profiles=0 WHERE user_id='viewer'").run();
  assert.equal((await meet.getNativeMember(env,'viewer','one')).id,'one'); // Existing connections survive discovery preference changes.
  db.prepare("UPDATE dating_preferences SET show_private_photo_profiles=1 WHERE user_id='viewer'").run();
  account('search-only');
  db.prepare("UPDATE dating_preferences SET min_age=40 WHERE user_id='viewer'").run();
  await assert.rejects(meet.getNativeMember(env,'viewer','search-only'),e=>e.status===404);
  db.prepare("UPDATE dating_preferences SET min_age=21 WHERE user_id='viewer'").run();
  db.prepare("UPDATE profiles SET latitude=0,longitude=40 WHERE user_id='search-only'").run();
  await assert.rejects(meet.getNativeMember(env,'viewer','search-only'),e=>e.status===404);
  db.prepare("UPDATE profiles SET latitude=NULL,longitude=NULL WHERE user_id='search-only'").run();
  db.prepare("INSERT INTO profile_photos(id,user_id,r2_key,blurred_r2_key,visibility,is_primary) VALUES('search-photo','search-only','search-original','search-blur','after_match',1)").run();
  db.prepare("UPDATE dating_preferences SET show_private_photo_profiles=0 WHERE user_id='viewer'").run();
  await assert.rejects(meet.getNativeMember(env,'viewer','search-only'),e=>e.status===404);
  db.prepare("UPDATE dating_preferences SET show_private_photo_profiles=1 WHERE user_id='viewer'").run();
  db.prepare("INSERT INTO likes(sender_id,recipient_id) VALUES('incognito','viewer')").run();
  assert.equal((await meet.getNativeMember(env,'viewer','incognito')).id,'incognito');
  db.prepare("DELETE FROM matches WHERE (user_a_id='two' AND user_b_id='viewer') OR (user_a_id='viewer' AND user_b_id='two')").run();
  assert.equal((await action.performDiscoveryAction(env,'viewer',{targetUserId:'two',action:'interest'})).status,200);
  assert.equal((await meet.getNativeMember(env,'viewer','two')).interest,'matched');
  console.log('PASS precise-distance filtering/null-location fallback, private-profile preference, incognito invitation and reciprocal-match repair at quota');
  const feedRoute = load('src/app/api/v1/meet/route.ts');
  const memberRoute = load('src/app/api/v1/members/[id]/route.ts');
  const interestRoute = load('src/app/api/v1/members/[id]/interest/route.ts');
  const photoRoute = load('src/app/api/v1/members/[id]/photos/[photoId]/route.ts');
  assert.equal((await feedRoute.GET(new Request('http://localhost/api/v1/meet'))).status,401);
  session = { user: { id: 'viewer' } };
  for (const query of ['limit=0','limit=abc','limit=2&limit=3','cursor=bad','unknown=value']) assert.equal((await feedRoute.GET(new Request('http://localhost/api/v1/meet?'+query))).status,400);
  const context = { params: Promise.resolve({ id:'one' }) };
  assert.equal((await memberRoute.GET(new Request('http://localhost/api/v1/members/one'),context)).status,200);
  for (const value of [null,[],{senderId:'spoofed'}]) assert.equal((await interestRoute.POST(new Request('http://localhost/api/v1/members/one/interest',{method:'POST',headers:{'X-TUNU-Client':'native'},body:JSON.stringify(value)}),context)).status,400);
  assert.equal((await interestRoute.POST(new Request('http://localhost/api/v1/members/one/interest',{method:'POST',headers:{Origin:'https://attacker.example','Sec-Fetch-Site':'cross-site'},body:'{}'}),context)).status,403);
  console.log('PASS versioned route authentication, malformed queries/bodies, sender spoofing and cross-site mutation rejection');
  let photoReads=0;
  env.PROFILE_PHOTOS.get=async()=>{ photoReads++; return { body:'local photo bytes',size:17,writeHttpMetadata(headers){headers.set('Content-Type','image/webp');headers.set('Cache-Control','public, max-age=86400');} }; };
  const photoRequest=new Request('http://localhost/api/v1/members/one/photos/photo0',{headers:{'X-TUNU-Photo-Timing':'1'}});
  const original=await photoRoute.GET(photoRequest,{params:Promise.resolve({id:'one',photoId:'photo0'})});
  assert.equal(original.status,200);assert.match(original.headers.get('server-timing'),/auth;dur=.*member;dur=.*photo;dur=.*storage;dur=.*ready;dur=/);assert.equal(original.headers.get('x-tunu-photo-bytes'),'17');assert.equal(original.headers.get('cache-control'),'private, no-store');assert.equal(original.headers.get('vary'),'Cookie');
  assert.equal((await photoRoute.GET(photoRequest,{params:Promise.resolve({id:'one',photoId:'photo2'})})).status,404);
  assert.equal((await photoRoute.GET(photoRequest,{params:Promise.resolve({id:'two',photoId:'photo0'})})).status,404);
  assert.equal(photoReads,1);
  console.log('PASS original-photo route ownership/privacy, no R2 read for locked photos and no-store overriding stored metadata');
  const previewRoute=load('src/app/api/v1/members/[id]/photos/[photoId]/preview/route.ts');
  const previewRequest=new Request('http://localhost/api/v1/members/one/photos/photo2/preview',{headers:{'X-TUNU-Photo-Timing':'1'}});
  const previewContext={params:Promise.resolve({id:'one',photoId:'photo2'})};
  const keys=[];
  env.PROFILE_PHOTOS.get=async key=>{keys.push(key);return {body:'blurred bytes',size:13,writeHttpMetadata(h){h.set('Cache-Control','public, max-age=86400');h.set('Content-Type','image/webp');}};};
  const preview=await previewRoute.GET(previewRequest,previewContext);
  assert.equal(preview.status,200);assert.equal(preview.headers.get('x-tunu-photo-bytes'),'13');assert.equal(await preview.text(),'blurred bytes');
  assert.deepEqual(keys,['private2']);assert.equal(preview.headers.get('cache-control'),'private, no-store');assert.equal(preview.headers.get('vary'),'Cookie');
  // Approval cannot make the preview endpoint return an original.
  db.prepare("UPDATE photo_access SET revoked_at=NULL WHERE owner_user_id='one'").run();
  assert.equal((await previewRoute.GET(previewRequest,previewContext)).status,200);assert.deepEqual(keys,['private2','private2']);
  assert.equal((await previewRoute.GET(previewRequest,{params:Promise.resolve({id:'two',photoId:'photo2'})})).status,404);
  session=null;assert.equal((await previewRoute.GET(previewRequest,previewContext)).status,401);session={user:{id:'viewer'}};
  db.prepare("INSERT INTO blocks(blocker_id,blocked_id) VALUES('one','viewer')").run();
  assert.equal((await previewRoute.GET(previewRequest,previewContext)).status,404);
  db.prepare("DELETE FROM blocks WHERE blocker_id='one' AND blocked_id='viewer'").run();
  db.prepare("UPDATE users SET status='suspended' WHERE id='one'").run();
  assert.equal((await previewRoute.GET(previewRequest,previewContext)).status,404);
  db.prepare("UPDATE users SET status='active' WHERE id='one'").run();
  db.prepare("UPDATE profile_photos SET blurred_r2_key=r2_key WHERE id='photo2'").run();
  assert.equal((await previewRoute.GET(previewRequest,previewContext)).status,404);assert.equal(keys.length,2);
  db.prepare("UPDATE profile_photos SET blurred_r2_key='missing-blur' WHERE id='photo2'").run();
  env.PROFILE_PHOTOS.get=async key=>{keys.push(key);return null;};
  assert.equal((await previewRoute.GET(previewRequest,previewContext)).status,404);assert.equal(keys.at(-1),'missing-blur');
  console.log('PASS blurred preview only, no original fallback, live safety/ownership/auth checks, no-store and truthful verification DTO');
  byteCacheEnabled=true;let cachedOriginReads=0;
  db.prepare("UPDATE profile_photos SET visibility='public' WHERE id='photo0'").run();
  env.PROFILE_PHOTOS.get=async key=>{cachedOriginReads++;const data=`bytes:${key}`;return{body:new Response(data).body,size:Buffer.byteLength(data),writeHttpMetadata(h){h.set('Content-Type','image/webp');}};};
  db.prepare("UPDATE profile_photos SET blurred_r2_key='private2' WHERE id='photo2'").run();
  const originalContext={params:Promise.resolve({id:'one',photoId:'photo0'})};
  let warm=await photoRoute.GET(photoRequest,originalContext);assert.equal(warm.status,200);assert.equal(warm.headers.get('x-tunu-photo-cache'),'miss');assert.equal(await warm.text(),'bytes:original0');await Promise.all(byteTasks.splice(0));
  warm=await photoRoute.GET(photoRequest,originalContext);assert.equal(warm.headers.get('x-tunu-photo-cache'),'hit');assert.equal(await warm.text(),'bytes:original0');assert.equal(cachedOriginReads,1);assert.equal(warm.headers.get('cache-control'),'private, no-store');assert.equal(warm.headers.get('vary'),'Cookie');assert.equal(warm.headers.has('x-tunu-object-size'),false);
  const denyWarm=async(status,route=photoRoute,context=originalContext,request=photoRequest)=>{const before=byteCacheLookups;const denied=await route.GET(request,context);assert.equal(denied.status,status);for(const name of ['x-tunu-photo-cache','x-tunu-photo-bytes','server-timing'])assert.equal(denied.headers.get(name),null);assert.equal(byteCacheLookups,before,'Denied requests cannot even look up warmed bytes');};
  session=null;await denyWarm(401);session={user:{id:'viewer'}};
  db.prepare("UPDATE users SET status='suspended' WHERE id='viewer'").run();await denyWarm(403);db.prepare("UPDATE users SET status='active' WHERE id='viewer'").run();
  db.prepare("UPDATE users SET status='paused' WHERE id='one'").run();await denyWarm(404);db.prepare("UPDATE users SET status='active' WHERE id='one'").run();
  for(const [from,to] of [['viewer','one'],['one','viewer']]){db.prepare('INSERT INTO blocks(blocker_id,blocked_id) VALUES(?,?)').run(from,to);await denyWarm(404);db.prepare('DELETE FROM blocks WHERE blocker_id=? AND blocked_id=?').run(from,to);}
  db.prepare("INSERT INTO reports(id,reporter_id,reported_user_id,category) VALUES('cache-report','viewer','one','other')").run();await denyWarm(404);db.prepare("DELETE FROM reports WHERE id='cache-report'").run();
  db.prepare("UPDATE profile_photos SET visibility='approval_required' WHERE id='photo0'").run();db.prepare("UPDATE photo_access SET revoked_at=1 WHERE owner_user_id='one'").run();await denyWarm(404);db.prepare("UPDATE profile_photos SET visibility='public' WHERE id='photo0'").run();
  warm=await previewRoute.GET(previewRequest,previewContext);assert.equal(warm.headers.get('x-tunu-photo-cache'),'miss');assert.equal(await warm.text(),'bytes:private2');await Promise.all(byteTasks.splice(0));warm=await previewRoute.GET(previewRequest,previewContext);assert.equal(warm.headers.get('x-tunu-photo-cache'),'hit');assert.equal(await warm.text(),'bytes:private2');
  db.prepare("UPDATE profile_photos SET visibility='after_match' WHERE id='photo2'").run();const privateContext={params:Promise.resolve({id:'one',photoId:'photo2'})};
  const beforePrivate=byteCacheLookups,beforePrivateReads=cachedOriginReads;
  for(let i=0;i<2;i++){warm=await photoRoute.GET(photoRequest,privateContext);assert.equal(warm.status,200);assert.equal(warm.headers.get('x-tunu-photo-cache'),'bypass');assert.equal(await warm.text(),'bytes:original2');}
  assert.equal(byteCacheLookups,beforePrivate);assert.equal(cachedOriginReads,beforePrivateReads+2);
  db.prepare("DELETE FROM matches WHERE (user_a_id='one' AND user_b_id='viewer') OR (user_a_id='viewer' AND user_b_id='one')").run();await denyWarm(404,photoRoute,privateContext);
  db.prepare("UPDATE profile_photos SET r2_key='replacement-uuid' WHERE id='photo0'").run();warm=await photoRoute.GET(photoRequest,originalContext);assert.equal(warm.headers.get('x-tunu-photo-cache'),'miss');assert.equal(await warm.text(),'bytes:replacement-uuid');await Promise.all(byteTasks.splice(0));
  db.prepare("DELETE FROM profile_photos WHERE id='photo0'").run();await denyWarm(404);
  console.log('PASS warmed public/preview bytes retain all live auth/safety/privacy/deletion gates; private originals bypass; replacement UUID invalidates; client no-store retained');
  db.close();
}
main().catch(error => { console.error(error); process.exitCode = 1; });
