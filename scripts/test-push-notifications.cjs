const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { DatabaseSync } = require('node:sqlite');
const { transformSync } = require('esbuild');
const db = new DatabaseSync(':memory:');
for (const file of fs.readdirSync('migrations').filter(file => file.endsWith('.sql')).sort()) db.exec(fs.readFileSync('migrations/' + file, 'utf8'));
const jobs=[],sends=[];let ticketError=null, receiptError=null;
let beforeBatch = null, notifications = 0, photoReads = 0, session = null, failWrite=false, failPut=false, failDelete=false;const objects=new Map();
const env = { DB: { prepare(sql) { let values = []; return {
  bind(...args) { values = args; return this; },
  async first() { return db.prepare(sql).get(...values) || null; },
  async all() { return { results: db.prepare(sql).all(...values) }; },
  async run() { if(failWrite&&/^(INSERT INTO profile_photos|UPDATE profile_photos SET r2_key)/.test(sql)){failWrite=false;throw Error("DB failure");} return { meta: db.prepare(sql).run(...values) }; },
}; }, async batch(statements) {
  if (beforeBatch) { const hook = beforeBatch; beforeBatch = null; hook(); }
  db.exec('BEGIN'); try { const results = []; for (const statement of statements) results.push(await statement.run()); db.exec('COMMIT'); return results; }
  catch (error) { db.exec('ROLLBACK'); throw error; }
} }, PROFILE_PHOTOS:{async put(key,body){objects.set(key,body);if(failPut&&key.includes('-private'))throw Error('R2 failure');},async delete(key){if(failDelete)throw Error('cleanup failure');objects.delete(key);},async get(key){return objects.has(key)?{body:objects.get(key),writeHttpMetadata(){}}:null}} };

const cache = {}, overrides = {
  'next/server': { NextResponse: { json: (body, init) => Response.json(body, init) } },
  '@/lib/analytics': { tryTrackEvent: async () => {} },
  '@opennextjs/cloudflare': {getCloudflareContext:async()=>({ctx:{waitUntil:p=>jobs.push(p)}})},
  '@/lib/email': {sendTunuEmail:async()=>{}},
  '@/lib/auth': { getAuth: async () => ({ api: { getSession: async () => session } }) },
  '@/lib/cloudflare': { getCloudflareEnv: async () => env },
};
function load(file) {
  if (cache[file]) return cache[file]; const module = { exports: {} };
  const source = transformSync(fs.readFileSync(file, 'utf8'), { loader: 'ts', format: 'cjs', target: 'es2022' }).code;
  vm.runInNewContext(source, { module, exports: module.exports, require(name) {
    if (overrides[name]) return overrides[name]; if (name.startsWith('@/')) return load('src/' + name.slice(2) + '.ts'); return require(name);
  }, Response, Headers, Request, URL, crypto, console, Date, Set, Map, atob, btoa, File, FormData, AbortSignal, fetch:async(url,options)=>{const body=JSON.parse(options.body);if(url.endsWith("getReceipts"))return Response.json({data:Object.fromEntries(body.ids.map(id=>[id,{status:receiptError?"error":"ok",details:{error:receiptError}}]))});sends.push(body);return Response.json({data:{status:ticketError?"error":"ok",id:"ticket"+sends.length,details:{error:ticketError}}});} });
  return cache[file] = module.exports;
}
function account(id) {
  db.prepare('INSERT INTO users(id,email,status) VALUES(?,?,?)').run(id, id+'@example.test', 'active');
  db.prepare('INSERT INTO "user"(id,name,email,"emailVerified","createdAt","updatedAt") VALUES(?,?,?,1,0,0)').run(id,id,id+'@example.test');
  db.prepare("INSERT INTO profiles(user_id,display_name,date_of_birth,city,country_code,bio,profile_completed_at) VALUES(?,?,'1995-01-15','Nairobi','KE','SQL regression member',1)").run(id,id);
}
function match(a,b,id,time=1) {
  db.prepare('INSERT INTO matches(id,user_a_id,user_b_id,created_at) VALUES(?,?,?,?)').run('match-'+id,a,b,time);
  db.prepare('INSERT INTO conversations(id,match_id,created_at) VALUES(?,?,?)').run(id,'match-'+id,time);
}

async function flush(){await new Promise(r=>setImmediate(r));await Promise.all(jobs.splice(0));}
async function main(){
 const registration=load('src/lib/services/push-registration.ts'),push=load('src/lib/services/native-push.ts'),notify=load('src/lib/notifications.ts'),prefs=load('src/lib/services/notification-preferences.ts');
 account('a');account('b');account('c');
 function auth(id){session={user:{id,name:id,email:id+'@example.test',emailVerified:true},session:{id:'session-'+id}};}
 for(const id of ['a','b','c'])db.prepare('INSERT INTO "session"(id,"expiresAt",token,"createdAt","updatedAt","userId") VALUES(?,?,?,0,0,?)').run('session-'+id,Date.now()+86400000,'test-session-'+id,id);
 const installationId='11111111-1111-4111-8111-111111111111',second='22222222-2222-4222-8222-222222222222';
 const token='ExpoPushToken[synthetic_test_token_111]',other='ExpoPushToken[synthetic_test_token_222]',input={installationId,token,platform:'android'};
 for(const bad of [null,{}, {...input,userId:'b'}, {...input,token:'https://attacker.test'}, {...input,platform:'web'}])await assert.rejects(registration.registerPushDevice(env,'a','session-a',bad),e=>e.status===400);
 await registration.registerPushDevice(env,'a','session-a',input);const first=db.prepare('SELECT id FROM native_push_devices').get().id;
 await registration.registerPushDevice(env,'a','session-a',input);assert.equal(db.prepare('SELECT id FROM native_push_devices').get().id,first);
 await registration.registerPushDevice(env,'b','session-b',input);assert.equal(db.prepare('SELECT user_id FROM native_push_devices').get().user_id,'b');
 await registration.unregisterPushDevice(env,'a','session-a',{installationId});assert.equal(db.prepare('SELECT COUNT(*) n FROM native_push_devices').get().n,1);
 await registration.unregisterPushDevice(env,'b','session-b',{installationId});assert.equal(db.prepare('SELECT COUNT(*) n FROM native_push_devices').get().n,0);
 await registration.registerPushDevice(env,'b','session-b',input);await registration.registerPushDevice(env,'b','session-b',{installationId:second,token:other,platform:'ios'});
 env.EXPO_PUSH_ENABLED='1';db.prepare("INSERT INTO likes(sender_id,recipient_id,created_at) VALUES('a','b',1)").run();
 const interest={userId:'b',type:'like',payload:{senderId:'a'},createdAt:1};await notify.createNotification(env,interest);await flush();assert.equal(sends.length,2);assert(!JSON.stringify(sends).includes('displayName'));assert.deepEqual(Object.keys(sends[0].data).sort(),['notificationId','recipientId','type','v']);
 await notify.createNotification(env,interest);await flush();assert.equal(sends.length,2);assert.equal(db.prepare('SELECT COUNT(*) n FROM notifications').get().n,1);
 const note=db.prepare('SELECT id FROM notifications').get().id;await push.sendExpoNotification(env,'b','like',note,interest.payload);assert.equal(sends.length,2);
 await prefs.saveNotificationPreferences(env,'b',{matches:true,messages:false,likes:false,introductions:true,emailActivity:false});assert.equal((await prefs.getNotificationPreferences(env,'b')).likes,false);
 await notify.createNotification(env,{...interest,createdAt:2});await flush();assert.equal(sends.length,2);
 const introductionSends=sends.length;
 await notify.createNotification(env,{userId:'c',type:'introduction',payload:{senderId:'a'},createdAt:2});await flush();
 assert.equal(db.prepare("SELECT COUNT(*) n FROM notifications WHERE user_id='c' AND type='introduction'").get().n,1);
 assert.equal(sends.length,introductionSends);
 match('a','b','ab');await notify.createNotification(env,{userId:'b',type:'match',payload:{otherUserId:'a',matchId:'match-ab',conversationId:'ab'}});await flush();assert.equal(sends.length,4);
 const messaging=load('src/lib/services/messaging.ts'),messageId='33333333-3333-4333-8333-333333333333';
 await prefs.saveNotificationPreferences(env,'b',{matches:true,messages:true,likes:true,introductions:true,emailActivity:false});
 await messaging.sendTextMessage(env,'a','ab',{body:'Never leak this private body',clientMessageId:messageId});await flush();assert.equal(sends.length,6);assert(!JSON.stringify(sends).includes('Never leak'));
 await messaging.sendTextMessage(env,'a','ab',{body:'Never leak this private body',clientMessageId:messageId});await flush();assert.equal(sends.length,6);
 const route=load('src/lib/services/native-notifications-response.ts');auth('b');const messageNote=db.prepare("SELECT id FROM notifications WHERE type='message'").get().id;
 let opened=await route.nativeNotificationsResponse(new Request('http://localhost/api/v1/notifications/'+messageNote+'/open',{method:'POST',headers:{'X-TUNU-Client':'native'}}),'open',messageNote);assert.equal((await opened.json()).data.target.id,'ab');
 auth('c');opened=await route.nativeNotificationsResponse(new Request('http://localhost/api/v1/notifications/'+messageNote+'/open',{method:'POST',headers:{'X-TUNU-Client':'native'}}),'open',messageNote);assert.equal((await opened.json()).data.target.kind,'matches');
 db.prepare("INSERT INTO blocks(blocker_id,blocked_id) VALUES('b','a')").run();assert.equal(await notify.createNotification(env,{...interest,createdAt:3}),null);await assert.rejects(messaging.sendTextMessage(env,'a','ab',{body:'blocked'}),e=>e.status===404);assert.equal(sends.length,6);
 auth('b');opened=await route.nativeNotificationsResponse(new Request('http://localhost/api/v1/notifications/'+messageNote+'/open',{method:'POST',headers:{'X-TUNU-Client':'native'}}),'open',messageNote);assert.equal((await opened.json()).data.target.kind,'matches');
 db.prepare('DELETE FROM blocks').run();db.prepare("UPDATE matches SET unmatched_at=1 WHERE id='match-ab'").run();assert.equal(await push.notificationEligible(env,'b','message',{senderId:'a',messageId,conversationId:'ab'}),false);
 db.prepare("UPDATE users SET status='suspended' WHERE id='a'").run();assert.equal(await notify.createNotification(env,{...interest,createdAt:4}),null);db.prepare("UPDATE users SET status='active' WHERE id='a'").run();
 ticketError='DeviceNotRegistered';await notify.createNotification(env,{...interest,createdAt:5});await flush();assert.equal(db.prepare('SELECT COUNT(*) n FROM native_push_devices').get().n,0);ticketError=null;
 await registration.registerPushDevice(env,'b','session-b',input);await notify.createNotification(env,{...interest,createdAt:6});await flush();db.prepare("UPDATE native_push_deliveries SET created_at=unixepoch()-1000 WHERE state='accepted'").run();receiptError='DeviceNotRegistered';await push.checkExpoReceipts(env);assert.equal(db.prepare('SELECT COUNT(*) n FROM native_push_devices').get().n,0);
 await registration.registerPushDevice(env,'b','session-b',input);db.prepare(`UPDATE "session" SET "expiresAt"=0 WHERE id='session-b'`).run();const before=sends.length;await notify.createNotification(env,{...interest,createdAt:7});await flush();assert.equal(sends.length,before);
 session=null;assert.equal((await route.nativeNotificationsResponse(new Request('http://localhost/api/v1/push-devices',{method:'PUT'}),'devices')).status,403);
 assert.equal((await route.nativeNotificationsResponse(new Request('http://localhost/api/v1/push-devices',{method:'PUT',headers:{'X-TUNU-Client':'native'}}),'devices')).status,401);
 auth('b');assert.equal((await route.nativeNotificationsResponse(new Request('http://localhost/api/v1/push-devices',{method:'PUT',headers:{'X-TUNU-Client':'native'},body:'{bad'}),'devices')).status,400);
 db.prepare("UPDATE users SET status='banned' WHERE id='b'").run();assert.equal((await route.nativeNotificationsResponse(new Request('http://localhost/api/v1/push-devices',{method:'PUT',headers:{'X-TUNU-Client':'native'},body:JSON.stringify(input)}),'devices')).status,403);
 // Exercise real shared interest/match triggers, rather than just delivery helpers.
 env.EXPO_PUSH_ENABLED='0';account('d');account('e');
 const discovery=load('src/lib/services/discovery-action.ts');
 let action=await discovery.performDiscoveryAction(env,'d',{targetUserId:'e',action:'interest'});assert.equal(action.status,200);await flush();
 action=await discovery.performDiscoveryAction(env,'d',{targetUserId:'e',action:'interest'});assert.equal(action.status,200);await flush();
 assert.equal(db.prepare("SELECT COUNT(*) n FROM notifications WHERE user_id='e' AND type='like'").get().n,1);
 action=await discovery.performDiscoveryAction(env,'e',{targetUserId:'d',action:'interest'});assert.equal(action.status,200);await flush();
 assert.equal(db.prepare("SELECT COUNT(*) n FROM notifications WHERE user_id IN ('d','e') AND type='match'").get().n,2);
 await discovery.performDiscoveryAction(env,'e',{targetUserId:'d',action:'interest'});await flush();assert.equal(db.prepare("SELECT COUNT(*) n FROM notifications WHERE user_id IN ('d','e') AND type='match'").get().n,2);
 console.log('PASS push registration ownership/idempotence/account switch/logout, shared preferences, notification/send dedupe, private payloads, match/message/interest events, safety/restrictions, stale routing, expired sessions, ticket/receipt cleanup and authenticated strict requests');db.close();
}
main().catch(e=>{console.error(e);process.exitCode=1;});
