const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { DatabaseSync } = require('node:sqlite');
const { transformSync } = require('esbuild');
const db = new DatabaseSync(':memory:');
for (const file of fs.readdirSync('migrations').filter(file => file.endsWith('.sql')).sort()) db.exec(fs.readFileSync('migrations/' + file, 'utf8'));
let beforeBatch = null, notifications = 0, photoReads = 0, session = null;
const env = { DB: { prepare(sql) { let values = []; return {
  bind(...args) { values = args; return this; },
  async first() { return db.prepare(sql).get(...values) || null; },
  async all() { return { results: db.prepare(sql).all(...values) }; },
  async run() { return { meta: db.prepare(sql).run(...values) }; },
}; }, async batch(statements) {
  if (beforeBatch) { const hook = beforeBatch; beforeBatch = null; hook(); }
  db.exec('BEGIN'); try { const results = []; for (const statement of statements) results.push(await statement.run()); db.exec('COMMIT'); return results; }
  catch (error) { db.exec('ROLLBACK'); throw error; }
} }, PROFILE_PHOTOS: { async get() { photoReads++; return { body: 'photo', writeHttpMetadata(headers) { headers.set('content-type','image/jpeg'); } }; } } };
const cache = {}, overrides = {
  'next/server': { NextResponse: { json: (body, init) => Response.json(body, init) } },
  '@/lib/analytics': { tryTrackEvent: async () => {} },
  '@/lib/notifications': { tryCreateNotification: async () => { notifications++; } },
  '@/lib/auth': { getAuth: async () => ({ api: { getSession: async () => session } }) },
  '@/lib/cloudflare': { getCloudflareEnv: async () => env },
};
function load(file) {
  if (cache[file]) return cache[file]; const module = { exports: {} };
  const source = transformSync(fs.readFileSync(file, 'utf8'), { loader: 'ts', format: 'cjs', target: 'es2022' }).code;
  vm.runInNewContext(source, { module, exports: module.exports, require(name) {
    if (overrides[name]) return overrides[name]; if (name.startsWith('@/')) return load('src/' + name.slice(2) + '.ts'); return require(name);
  }, Response, Headers, Request, URL, crypto, console, Date, Set, Map, atob, btoa });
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
async function main() {
  const shared=load('src/lib/services/messaging.ts'), native=load('src/lib/services/native-messaging.ts');
  for(const id of ['a','b','c','d'])account(id); match('a','b','ab');
  const unavailable=promise=>assert.rejects(promise,e=>[403,404].includes(e.status));
  await unavailable(shared.resolveConversation(env,'a','c'));
  await unavailable(shared.resolveConversation(env,'a','a'));
  await unavailable(shared.messageRows(env,'c','ab'));
  await unavailable(shared.messageRows(env,'a','unknown'));
  assert.equal((await shared.resolveConversation(env,'a','b')).id,'ab');
  assert.equal(db.prepare('SELECT COUNT(*) n FROM conversations').get().n,1);
  const key=crypto.randomUUID();
  let first=await shared.sendTextMessage(env,'a','ab',{body:'  Hello B  ',clientMessageId:key});
  assert.equal(first.body,'Hello B'); assert.equal(first.sender_id,'a'); assert.equal(notifications,1);
  db.prepare('UPDATE messages SET created_at=100 WHERE id=?').run(key);
  const retried=await shared.sendTextMessage(env,'a','ab',{body:'Hello B',clientMessageId:key});
  assert.equal(retried.created_at,100); assert.equal(notifications,1); assert.equal(db.prepare('SELECT COUNT(*) n FROM messages').get().n,1);
  for(const input of [{body:''},{body:'   '},{body:'x'.repeat(2001)},{body:5},{body:'x',sender_id:'b'},{body:'x',clientMessageId:'bad'},null]) await assert.rejects(shared.sendTextMessage(env,'a','ab',input),e=>e.status===400);
  await assert.rejects(shared.sendTextMessage(env,'a','ab',{body:'changed',clientMessageId:key}),e=>e.status===409);
  await assert.rejects(shared.sendTextMessage(env,'b','ab',{body:'Hello B',clientMessageId:key}),e=>e.status===409);
  db.prepare('UPDATE messages SET deleted_at=1 WHERE id=?').run(key);
  await assert.rejects(shared.sendTextMessage(env,'a','ab',{body:'Hello B',clientMessageId:key}),e=>e.status===409);
  db.prepare('UPDATE messages SET deleted_at=NULL WHERE id=?').run(key);
  const reply=await shared.sendTextMessage(env,'b','ab',{body:'<script>literal text</script>',clientMessageId:crypto.randomUUID()});
  assert.equal(reply.body,'<script>literal text</script>');
  const maximum=await shared.sendTextMessage(env,'a','ab',{body:'x'.repeat(2000)});assert.equal(maximum.body.length,2000);
  console.log('PASS matched membership, canonical conversation, trimmed text limits, forged sender rejection, canonical retry timestamps and ID conflicts');

  for(const who of ['a','b']) for(const status of ['suspended','banned','deleted']) {
    db.prepare('UPDATE users SET status=? WHERE id=?').run(status,who);
    await unavailable(shared.messageRows(env,'a','ab'));await unavailable(shared.sendTextMessage(env,'a','ab',{body:'blocked'}));
    await unavailable(shared.resolveConversation(env,'a','b'));db.prepare("UPDATE users SET status='active' WHERE id=?").run(who);
  }
  for(const [a,b] of [['a','b'],['b','a']]) {
    db.prepare('INSERT INTO blocks(blocker_id,blocked_id) VALUES(?,?)').run(a,b);
    await unavailable(shared.messageRows(env,'a','ab'));await unavailable(shared.sendTextMessage(env,'b','ab',{body:'blocked'}));
    await unavailable(shared.markConversationRead(env,'a','ab'));db.prepare('DELETE FROM blocks').run();
  }
  db.prepare("UPDATE matches SET unmatched_at=1 WHERE id='match-ab'").run();await unavailable(shared.messageRows(env,'a','ab'));await unavailable(shared.sendTextMessage(env,'b','ab',{body:'ended'}));db.prepare('UPDATE matches SET unmatched_at=NULL').run();
  for(const status of ['paused','under_review']) {db.prepare('UPDATE users SET status=? WHERE id=?').run(status,'b');assert.equal((await shared.requireConversation(env,'a','ab')).id,'ab');}
  db.prepare("UPDATE users SET status='active' WHERE id='b'").run();db.prepare("UPDATE profiles SET is_discoverable=0 WHERE user_id='b'").run();
  db.prepare("INSERT INTO reports(id,reporter_id,reported_user_id,category) VALUES('r','a','b','other')").run();
  assert.equal((await shared.requireConversation(env,'a','ab')).id,'ab');await shared.sendTextMessage(env,'a','ab',{body:'Report preserves existing conversation'});
  const before=db.prepare('SELECT COUNT(*) n FROM messages').get().n;
  beforeBatch=()=>db.prepare("INSERT INTO blocks(blocker_id,blocked_id) VALUES('b','a')").run();
  await unavailable(shared.sendTextMessage(env,'a','ab',{body:'Race must not insert'}));assert.equal(db.prepare('SELECT COUNT(*) n FROM messages').get().n,before);db.prepare('DELETE FROM blocks').run();
  beforeBatch=()=>db.prepare("UPDATE users SET status='banned' WHERE id='b'").run();
  await unavailable(shared.sendTextMessage(env,'a','ab',{body:'Restriction race must not insert'}));assert.equal(db.prepare('SELECT COUNT(*) n FROM messages').get().n,before);db.prepare("UPDATE users SET status='active' WHERE id='b'").run();
  beforeBatch=()=>db.prepare("UPDATE matches SET unmatched_at=1 WHERE id='match-ab'").run();
  await unavailable(shared.sendTextMessage(env,'a','ab',{body:'Unmatch race must not insert'}));assert.equal(db.prepare('SELECT COUNT(*) n FROM messages').get().n,before);db.prepare('UPDATE matches SET unmatched_at=NULL').run();
  console.log('PASS bidirectional blocks, ended matches, both restricted accounts, write-time safety recheck and unchanged report/paused/hidden-member semantics');

  db.prepare('DELETE FROM messages').run();
  for(let i=0;i<7;i++)db.prepare('INSERT INTO messages(id,conversation_id,sender_id,body,created_at) VALUES(?,?,?,?,?)').run('msg-'+i,'ab',i%2?'a':'b','History '+i,200);
  let page=await native.nativeMessages(env,'a','ab',null,3);assert.deepEqual(Array.from(page.messages,m=>m.id),['msg-4','msg-5','msg-6']);assert.ok(page.olderCursor);
  const anchor=page.olderCursor;db.prepare("UPDATE messages SET deleted_at=1 WHERE id='msg-4'").run();
  page=await native.nativeMessages(env,'a','ab',anchor,3);assert.deepEqual(Array.from(page.messages,m=>m.id),['msg-1','msg-2','msg-3']);
  page=await native.nativeMessages(env,'a','ab',page.olderCursor,3);assert.deepEqual(Array.from(page.messages,m=>m.id),['msg-0']);assert.equal(page.olderCursor,null);
  for(const [viewer,scope,raw] of [['b','ab',anchor],['a','other',anchor],['a','ab','bad']]) assert.throws(()=>native.decodeMessagingCursor(raw,viewer,scope),e=>e.code==='CURSOR_INVALID');
  assert.equal((await shared.conversationRows(env,'a'))[0].unread_count,3); // Soft-deleted incoming message omitted.
  await shared.markConversationRead(env,'a','ab','msg-2');assert.equal((await shared.conversationRows(env,'a'))[0].unread_count,1);
  await assert.rejects(shared.markConversationRead(env,'a','ab','outside'),e=>e.status===400);
  await shared.markConversationRead(env,'a','ab','msg-6');assert.equal((await shared.conversationRows(env,'a'))[0].unread_count,0);
  match('a','c','ac',1);match('a','d','ad',1);
  let listing=await native.nativeConversations(env,'a',null,1);assert.equal(listing.conversations[0].id,'ab');
  listing=await native.nativeConversations(env,'a',listing.nextCursor,1);assert.equal(listing.conversations[0].id,'ac');
  const next=listing.nextCursor;db.prepare("UPDATE matches SET unmatched_at=1 WHERE id='match-ac'").run();
  listing=await native.nativeConversations(env,'a',next,1);assert.equal(listing.conversations[0].id,'ad');assert.equal(listing.nextCursor,null);
  console.log('PASS stable timestamp/ID ordering, older/list keyset pages after removed anchors, viewer/thread cursor scope and visible-through unread markers');

  db.prepare("INSERT INTO profile_photos(id,user_id,r2_key,blurred_r2_key,visibility,is_primary) VALUES('photo-b','b','secret-key','secret-blur','approval_required',1)").run();
  session={user:{id:'a'}};
  const listRoute=load('src/app/api/v1/conversations/route.ts'), route=load('src/app/api/v1/conversations/[id]/messages/route.ts'), photo=load('src/app/api/v1/conversations/[id]/photo/route.ts');
  const context={params:Promise.resolve({id:'ab'})},url='http://localhost/api/v1/conversations/ab/messages';
  const response=await route.GET(new Request(url),context);assert.equal(response.status,200);assert.match(response.headers.get('cache-control'),/no-store/);
  const data=(await response.json()).data;assert.equal(data.conversation.member.photo.locked,true);assert.equal(data.conversation.member.photo.url,null);
  const json=JSON.stringify(data);for(const field of ['secret-key','date_of_birth','sender_id','email','read_at','r2_key'])assert.equal(json.includes(field),false);
  assert.equal((await photo.GET(new Request('http://localhost/photo'),context)).status,404);assert.equal(photoReads,0);
  db.prepare("UPDATE profile_photos SET visibility='after_match'").run();assert.equal((await photo.GET(new Request('http://localhost/photo'),context)).status,200);assert.equal(photoReads,1);
  for(const query of ['limit=0','limit=51','limit=1.1','limit=1&limit=2','viewer=b','cursor=bad','cursor=a&cursor=b']) assert.equal((await route.GET(new Request(url+'?'+query),context)).status,400);
  const post=body=>new Request(url,{method:'POST',headers:{'content-type':'application/json','X-TUNU-Client':'native',Origin:'http://localhost'},body});
  assert.equal((await route.POST(post('{bad'),context)).status,400);assert.equal((await route.POST(post(JSON.stringify({body:'x',senderId:'b'})),context)).status,400);
  assert.equal((await route.POST(new Request(url,{method:'POST',headers:{Origin:'https://attacker.test','content-type':'application/json'},body:'{"body":"x"}'}),context)).status,403);
  const responseSend=await route.POST(post(JSON.stringify({body:'Native endpoint'})),context);assert.equal(responseSend.status,200);assert.equal((await responseSend.json()).data.message.mine,true);
  assert.equal((await route.PATCH(new Request(url,{method:'PATCH',headers:{'content-type':'application/json','X-TUNU-Client':'native'},body:'{}'}),context)).status,400);
  session=null;assert.equal((await route.GET(new Request(url),context)).status,401);assert.equal((await listRoute.GET(new Request('http://localhost/api/v1/conversations'))).status,401);
  session={user:{id:'c'}};assert.equal((await route.GET(new Request(url),context)).status,404);
  const web=load('src/app/api/messages/[conversationId]/route.ts');session={user:{id:'a'}};
  const wc={params:Promise.resolve({conversationId:'ab'})};assert.equal((await web.GET(new Request(url),wc)).status,200);
  const wid=crypto.randomUUID();const firstWeb=await web.POST(post(JSON.stringify({body:'Web shared',clientMessageId:wid})),wc);assert.equal(firstWeb.status,200);
  const webRetry=await web.POST(post(JSON.stringify({body:'Web shared',clientMessageId:wid})),wc);assert.equal((await webRetry.json()).createdAt,(await firstWeb.json()).createdAt);
  db.prepare("INSERT INTO blocks(blocker_id,blocked_id) VALUES('a','b')").run();assert.equal((await web.GET(new Request(url),wc)).status,404);assert.equal((await route.POST(post('{"body":"blocked"}'),context)).status,404);assert.equal((await photo.GET(new Request(url),context)).status,404);assert.equal(photoReads,1);
  console.log('PASS native/web shared adapters, authentication, malformed/CSRF/spoofed requests, no-store safe DTO, canonical retry, private R2 and stale-route block denial');
  db.close();
}
main().catch(error=>{console.error(error);process.exitCode=1;});
