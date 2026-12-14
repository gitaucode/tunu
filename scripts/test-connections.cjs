const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { DatabaseSync } = require('node:sqlite');
const { transformSync } = require('esbuild');
const db = new DatabaseSync(':memory:');
for (const file of fs.readdirSync('migrations').filter(file => file.endsWith('.sql')).sort()) db.exec(fs.readFileSync('migrations/' + file, 'utf8'));
let statements = 0;
const env = { DB: { prepare(sql) { statements++; let values = []; return {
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
 const service=load('src/lib/services/native-connections.ts');
 const shared=load('src/lib/services/connections.ts');
 const meet=load('src/lib/services/native-meet.ts');
 const action=load('src/lib/services/discovery-action.ts');
 account('a');account('b');account('c');account('d');
 const page=(viewer,kind,cursor=null,limit=10)=>service.getNativeConnections(env,viewer,kind,cursor,limit);
 assert.equal((await page('a','matches')).entries.length,0);
 assert.equal((await action.performDiscoveryAction(env,'a',{targetUserId:'b',action:'interest'})).status,200);
 db.prepare("UPDATE profiles SET created_at=1 WHERE user_id IN ('a','b')").run();
 db.prepare("UPDATE likes SET created_at=100 WHERE sender_id='a' AND recipient_id='b'").run();
 let sent=await page('a','sent');assert.equal(sent.entries[0].member.id,'b');assert.equal(sent.entries[0].member.interest,'sent');assert.equal(sent.entries[0].createdAt,100);
 let incoming=await page('b','received');assert.equal(incoming.gated,true);assert.equal(incoming.counts.received,1);assert.equal(incoming.entries.length,0);assert.equal(incoming.nextCursor,null);assert.equal(JSON.stringify(incoming).includes('displayName'),false);
 assert.equal((await shared.getConnectionRows(env,'b','received')).length,0);
 const checkAccess=async(viewer,target,expected)=>{const before=statements;assert.equal(await shared.canAccessConnection(env,viewer,target),expected);assert.equal(statements-before,1,'Relationship and current entitlement use one authoritative SQL query');};
 await checkAccess('a','b',true);
 await checkAccess('b','a',false);
 db.prepare("INSERT INTO tunu_plus_entitlements(user_id,plus_until,last_source) VALUES('b',unixepoch()+86400,'admin')").run();
 await checkAccess('b','a',true);
 incoming=await page('b','received');assert.equal(incoming.gated,false);assert.equal(incoming.entries[0].member.id,'a');assert.equal(incoming.entries[0].member.interest,'none');assert.equal(incoming.entries[0].createdAt,100);
 db.prepare("UPDATE dating_preferences SET min_age=60,max_age=70 WHERE user_id='b'").run();
 assert.equal((await meet.getNativeMember(env,'b','a')).id,'a');
 db.prepare("UPDATE tunu_plus_entitlements SET plus_until=1 WHERE user_id='b'").run();assert.equal((await page('b','received')).gated,true);
 await checkAccess('b','a',false);
 await assert.rejects(meet.getNativeMember(env,'b','a'),e=>e.status===404); // No premium relationship bypass for free viewers.
 db.prepare("UPDATE dating_preferences SET min_age=21,max_age=45 WHERE user_id='b'").run();
 db.prepare("UPDATE tunu_plus_entitlements SET plus_until=unixepoch()+86400 WHERE user_id='b'").run();
 console.log('PASS sent canonical state and server-enforced count-only free/expired vs active TUNU+ received gate');
 for(const [i,visibility] of ['after_match','approval_required','public'].entries()) db.prepare('INSERT INTO profile_photos(id,user_id,r2_key,blurred_r2_key,visibility,position,is_primary) VALUES(?,?,?,?,?,?,?)').run('p'+i,'b','secret-original'+i,'secret-blurred'+i,visibility,i,i===0?1:0);
 sent=await page('a','sent');assert.equal(sent.entries[0].member.photos[0].url,null);
 assert.equal((await action.performDiscoveryAction(env,'b',{targetUserId:'a',action:'interest'})).status,200);
 db.prepare('UPDATE matches SET created_at=150').run();
 for(const [viewer,target] of [['a','b'],['b','a']]) {const matches=await page(viewer,'matches');assert.equal(matches.entries[0].member.id,target);assert.equal(matches.entries[0].member.interest,'matched');assert.equal(matches.entries[0].createdAt,150);assert.equal((await page(viewer,'sent')).entries.length,0);assert.equal((await page(viewer,'received')).entries.length,0);}
 assert.equal((await page('a','matches')).entries[0].member.photos[0].locked,false);assert.equal((await meet.getNativeMember(env,'a','b')).photos[1].locked,true);
 const json=JSON.stringify(await page('a','matches'));for(const field of ['secret-original','secret-blurred','date_of_birth','email','conversation_id','last_message','latitude']) assert.equal(json.includes(field),false);
 assert.equal((await action.performDiscoveryAction(env,'a',{targetUserId:'b',action:'interest'})).status,200);assert.equal(db.prepare("SELECT COUNT(*) n FROM matches").get().n,1);assert.equal(db.prepare("SELECT COUNT(*) n FROM likes").get().n,2);
 db.prepare("UPDATE dating_preferences SET min_age=60,max_age=70,max_distance_km=1,show_private_photo_profiles=0 WHERE user_id='a'").run();assert.equal((await page('a','matches')).entries[0].member.id,'b');assert.equal((await meet.getNativeMember(env,'a','b')).id,'b');
 console.log('PASS reciprocal match, duplicate idempotency, pending removal, match/approval photo privacy, safe DTO and preference-independent relationship profile access');
 const hide=async()=>{assert.equal((await page('a','matches')).entries.length,0);await assert.rejects(meet.getNativeMember(env,'a','b'),e=>e.status===404);};
 for(const status of ['paused','under_review','suspended','banned','deleted']) {db.prepare("UPDATE users SET status=? WHERE id='b'").run(status);await hide();} db.prepare("UPDATE users SET status='active' WHERE id='b'").run();
 for(const field of ['is_discoverable','profile_completed_at']){db.prepare('UPDATE profiles SET '+field+'=? WHERE user_id=?').run(field==='is_discoverable'?0:null,'b');await hide();db.prepare('UPDATE profiles SET '+field+'=1 WHERE user_id=?').run('b');}
 for(const direction of [['a','b'],['b','a']]) {db.prepare('INSERT INTO blocks(blocker_id,blocked_id) VALUES(?,?)').run(...direction);await hide();db.prepare('DELETE FROM blocks').run();}
 db.prepare("INSERT INTO reports(id,reporter_id,reported_user_id,category,status) VALUES('r','a','b','other','dismissed')").run();await hide();assert.equal((await page('b','matches')).entries[0].member.id,'a');db.prepare('DELETE FROM reports').run();
 db.prepare('UPDATE matches SET unmatched_at=1').run();assert.equal((await page('a','matches')).entries.length,0);assert.equal((await page('a','sent')).entries.length,0);db.prepare('UPDATE matches SET unmatched_at=NULL').run();
 console.log('PASS both-direction blocks, reporter-only exclusion regardless review status, all inactive/hidden/incomplete and ended-match exclusions');
 db.prepare("UPDATE dating_preferences SET min_age=21,max_age=45,show_private_photo_profiles=1 WHERE user_id='a'").run();
 for(const id of ['c','d']) db.prepare("INSERT INTO likes(sender_id,recipient_id,created_at) VALUES('a',?,123)").run(id);
 let first=await page('a','sent',null,1);assert.equal(first.entries[0].member.id,'c');assert.ok(first.nextCursor);
 let second=await page('a','sent',first.nextCursor,1);assert.equal(second.entries[0].member.id,'d');assert.equal(second.nextCursor,null);
 for(const [viewer,kind,cursor] of [['a','matches',first.nextCursor],['b','sent',first.nextCursor],['a','sent','bad']]) await assert.rejects(page(viewer,kind,cursor),e=>e.code==='CURSOR_INVALID');
 db.prepare("DELETE FROM likes WHERE sender_id='a' AND recipient_id='c'").run();assert.equal((await page('a','sent',first.nextCursor,1)).entries[0].member.id,'d');
 db.prepare("INSERT INTO user_settings(user_id,incognito_mode) VALUES('d',1)").run();db.prepare("INSERT INTO tunu_plus_entitlements(user_id,plus_until,last_source) VALUES('d',unixepoch()+86400,'admin')").run();assert.equal((await page('a','sent')).entries.length,0);
 db.prepare("INSERT INTO likes(sender_id,recipient_id) VALUES('d','a')").run();assert.equal((await meet.getNativeMember(env,'a','d')).id,'d');
 console.log('PASS stable timestamp/ID keyset pagination, removed anchor, cursor scope/malformed rejection and active Plus incognito invitation');
 db.prepare("INSERT INTO likes(sender_id,recipient_id) VALUES('c','a')").run();
 db.prepare("INSERT INTO tunu_plus_entitlements(user_id,plus_until,last_source) VALUES('a',unixepoch()+86400,'admin')").run();
 assert.equal((await page('a','received')).entries[0].member.id,'c');
 for (const status of ['paused','deleted']) {
   db.prepare("UPDATE users SET status=? WHERE id='c'").run(status);
   assert.equal((await page('a','received')).counts.received,0);
 }
 db.prepare("UPDATE users SET status='active' WHERE id='c'").run();
 db.prepare("INSERT INTO reports(id,reporter_id,reported_user_id,category) VALUES('r2','a','c','other')").run();
 assert.equal((await page('a','received')).entries.length,0);assert.equal((await page('a','received')).counts.received,0);
 db.prepare("DELETE FROM reports WHERE id='r2'").run();
 db.prepare("UPDATE profiles SET is_discoverable=0 WHERE user_id='c'").run();
 assert.equal((await page('a','received')).entries.length,0);
 db.prepare("UPDATE profiles SET is_discoverable=1 WHERE user_id='c'").run();
 db.prepare("DELETE FROM likes WHERE sender_id='d' AND recipient_id='a'").run();
 db.prepare("UPDATE user_settings SET incognito_mode=0 WHERE user_id='d'").run();
 assert.equal((await page('a','sent')).entries[0].member.id,'d');
 db.prepare("INSERT INTO blocks(blocker_id,blocked_id) VALUES('d','a')").run();
 assert.equal((await page('a','sent')).entries.length,0);assert.equal((await page('a','sent')).counts.sent,0);
 console.log('PASS received/sent eligibility counts share the same privacy and safety exclusions as their rows');
 for(let i=0;i<20;i++) {
  const id='bulk_'+String(i).padStart(2,'0');account(id);
  db.prepare('INSERT INTO likes(sender_id,recipient_id,created_at) VALUES(?,?,200)').run('a',id);
  db.prepare('INSERT INTO profile_photos(id,user_id,r2_key,blurred_r2_key,visibility,is_primary) VALUES(?,?,?,?,?,1)').run('photo_'+id,id,'original_'+id,'blur_'+id,i%2?'approval_required':'public');
 }
 const before=statements;const bulk=await page('a','sent',null,20);
 assert.equal(bulk.entries.length,20);assert.ok(statements-before<50,'A full page must fit a bounded database query budget');
 bulk.entries.forEach(({member},index)=>{assert.equal(member.id,'bulk_'+String(index).padStart(2,'0'));assert.equal(member.photos[0].locked,Boolean(index%2));if(!member.photos[0].locked)assert.ok(member.photos[0].url.includes('/'+member.id+'/'));else assert.equal(member.photos[0].url,null);});
 console.log('PASS full-page batch query budget and per-member photo isolation');
 const routes=['interests/sent','interests/received','matches'];
 for(const path of routes) {const route=load('src/app/api/v1/'+path+'/route.ts');session=null;assert.equal((await route.GET(new Request('http://localhost/api/v1/'+path))).status,401);session={user:{id:'a'}};
 for(const q of ['viewer=b','limit=0','limit=1.5','limit=21','limit=1&limit=2','cursor=bad','cursor=a&cursor=b']) assert.equal((await route.GET(new Request('http://localhost/api/v1/'+path+'?'+q))).status,400);
 const response=await route.GET(new Request('http://localhost/api/v1/'+path));assert.equal(response.status,200);assert.match(response.headers.get('cache-control'),/no-store/);}
 await assert.rejects(page('missing','matches'),e=>e.status===403);
 console.log('PASS authenticated session ownership, no-store responses and malformed/duplicate/spoofed queries');
 // Direction C: a like can point at a photo or prompt and carry a TUNU-written introduction.
 account('e');account('f');account('g');
 db.prepare("INSERT INTO profile_prompts(id,user_id,prompt_key,answer,position) VALUES('fp','f','ideal_first_date','Bookshops and long walks.',0)").run();
 db.prepare("INSERT INTO profile_photos(id,user_id,r2_key,blurred_r2_key,visibility,is_primary) VALUES('gp','g','orig-g','blur-g','public',1)").run();
 const likeRow=(from,to)=>db.prepare('SELECT liked_kind,liked_ref FROM likes WHERE sender_id=? AND recipient_id=?').get(from,to);
 assert.equal((await meet.getNativeMember(env,'e','f')).prompts[0].key,'ideal_first_date');
 assert.equal((await meet.getNativeMember(env,'e','g')).photos[0].id,'gp');
 assert.equal((await meet.getNativeMember(env,'e','f')).acceptsIntroductions,false);
 assert.equal((await action.performDiscoveryAction(env,'e',{targetUserId:'f',action:'intro',templateKey:'noticed_you',liked:{kind:'prompt',ref:'ideal_first_date'}})).status,403);
 assert.equal(likeRow('e','f'),undefined,'A refused introduction must not record a like');
 db.prepare("INSERT INTO user_settings(user_id,allow_introductions) VALUES('f',1)").run();
 assert.equal((await meet.getNativeMember(env,'e','f')).acceptsIntroductions,true);
 for (const liked of [{kind:'prompt',ref:'green_flag'},{kind:'photo',ref:'gp'},{kind:'prompt',ref:'missing'}])
   assert.equal((await action.performDiscoveryAction(env,'e',{targetUserId:'f',action:'interest',liked})).status,400,'A like can only point at the member’s own photo or prompt');
 assert.equal(likeRow('e','f'),undefined);
 assert.equal((await action.performDiscoveryAction(env,'e',{targetUserId:'f',action:'intro',templateKey:'noticed_you',liked:{kind:'prompt',ref:'ideal_first_date'}})).status,200);
 assert.deepEqual({...likeRow('e','f')},{liked_kind:'prompt',liked_ref:'ideal_first_date'});
 assert.equal((await action.performDiscoveryAction(env,'e',{targetUserId:'g',action:'interest',liked:{kind:'photo',ref:'gp'}})).status,200);
 assert.deepEqual({...likeRow('e','g')},{liked_kind:'photo',liked_ref:'gp'});
 db.prepare("INSERT INTO tunu_plus_entitlements(user_id,plus_until,last_source) VALUES('f',unixepoch()+86400,'admin')").run();
 const received=(await page('f','received')).entries.find(entry=>entry.member.id==='e');
 assert.deepEqual({...received.liked},{kind:'prompt',question:'My ideal first date is...'});
 assert.equal(received.introduction,'Your profile caught my attention—what should I ask you about first?');
 const sentToG=(await page('e','sent')).entries.find(entry=>entry.member.id==='g');
 assert.deepEqual({...sentToG.liked},{kind:'photo',question:null});assert.equal(sentToG.introduction,null);
 const matched=await (await action.performDiscoveryAction(env,'f',{targetUserId:'e',action:'interest'})).json();
 assert.equal(matched.matched,true);assert.equal(matched.carriedIntroduction,true);
 const firstMessage=db.prepare('SELECT sender_id,body FROM messages WHERE conversation_id=?').get(matched.conversationId);
 assert.equal(firstMessage.sender_id,'e');
 assert.equal(firstMessage.body,'About your answer to “My ideal first date is...”: Your profile caught my attention—what should I ask you about first?');
 console.log('PASS liked photo/prompt ownership, refused-introduction rollback, received/sent detail, and match message that names the liked prompt');
 db.close();
}
main().catch(error=>{console.error(error);process.exitCode=1;});
