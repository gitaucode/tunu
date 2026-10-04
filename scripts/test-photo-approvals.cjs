const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { DatabaseSync } = require('node:sqlite');
const { transformSync } = require('esbuild');
const db = new DatabaseSync(':memory:');
for (const file of fs.readdirSync('migrations').filter(file => file.endsWith('.sql')).sort()) db.exec(fs.readFileSync('migrations/' + file, 'utf8'));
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
  '@/lib/notifications': { tryCreateNotification: async () => { notifications++; } },
  '@/lib/auth': { getAuth: async () => ({ api: { getSession: async () => session } }) },
  '@/lib/cloudflare': { getCloudflareEnv: async () => env },
};
function load(file) {
  if (cache[file]) return cache[file]; const module = { exports: {} };
  const source = transformSync(fs.readFileSync(file, 'utf8'), { loader: 'ts', format: 'cjs', target: 'es2022' }).code;
  vm.runInNewContext(source, { module, exports: module.exports, require(name) {
    if (overrides[name]) return overrides[name]; if (name.startsWith('@/')) return load('src/' + name.slice(2) + '.ts'); return require(name);
  }, Response, Headers, Request, URL, crypto, console, Date, Set, Map, atob, btoa, File, FormData });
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
async function main(){
 const approvals=load('src/lib/services/photo-approvals.ts'),photoAccess=load('src/lib/services/photo-access.ts'),safety=load('src/lib/services/safety.ts');
 account('a');account('b');account('c');match('a','b','ab');session={user:{id:'a',name:'A',email:'a@example.test',emailVerified:true}};
 db.prepare("INSERT INTO profile_photos(id,user_id,r2_key,blurred_r2_key,visibility,is_primary,position) VALUES('pa','a','original','blur','approval_required',1,0)").run();objects.set('original','original bytes');objects.set('blur','blurred bytes');
 async function access(viewer='b'){const p=await photoAccess.getPhotoAccess(env,viewer,'pa');return photoAccess.canSeeOriginalPhoto(p.visibility,Boolean(p.is_owner),Boolean(p.blocked),Boolean(p.matched),Boolean(p.approved));}
 assert.equal(await access(),false);
 for(const input of [null,{}, {viewerUserId:'a',allow:true},{viewerUserId:'b',allow:'true'},{viewerUserId:'b',allow:true,ownerId:'c'}])await assert.rejects(approvals.updatePhotoApproval(env,'a',input),e=>e.status===400);
 await assert.rejects(approvals.updatePhotoApproval(env,'c',{viewerUserId:'b',allow:true}),e=>e.status===403);
 assert((await approvals.updatePhotoApproval(env,'a',{viewerUserId:'b',allow:true})).allowed);assert(await access());
 const time=db.prepare("SELECT granted_at FROM photo_access WHERE owner_user_id='a'").get().granted_at;
 await approvals.updatePhotoApproval(env,'a',{viewerUserId:'b',allow:true});assert.equal(db.prepare('SELECT COUNT(*) n FROM photo_access').get().n,1);assert.equal(db.prepare("SELECT granted_at FROM photo_access WHERE owner_user_id='a'").get().granted_at,time);
 const list=await approvals.getPhotoApprovals(env,'a',null,10);assert.equal(list.ownerId,'a');assert.equal(list.entries[0].member.id,'b');assert.equal(list.entries[0].allowed,true);assert(!JSON.stringify(list).includes('r2_key'));
 const webApproval=load('src/app/api/photo-access/route.ts');const sharedWeb=await webApproval.PATCH(new Request('http://localhost/api/photo-access',{method:'PATCH',headers:{Origin:'http://localhost','Content-Type':'application/json'},body:JSON.stringify({viewerUserId:'b',allow:true})}));assert.equal(sharedWeb.status,200);assert.deepEqual(await sharedWeb.json(),{ok:true,allowed:true});
 const nativeRoute=load('src/app/api/v1/members/[id]/photos/[photoId]/route.ts'),legacyRoute=load('src/app/api/photos/[photoId]/route.ts');
 session={user:{id:'b',name:'B',email:'b@example.test',emailVerified:true}};
 const nativeRead=()=>nativeRoute.GET(new Request('http://localhost/api/v1/members/a/photos/pa'),{params:Promise.resolve({id:'a',photoId:'pa'})});
 assert.equal((await nativeRead()).status,200);
 await approvals.updatePhotoApproval(env,'a',{viewerUserId:'b',allow:false});assert.equal(await access(),false);assert.equal((await nativeRead()).status,404);
 const blurred=await legacyRoute.GET(new Request('http://localhost/api/photos/pa'),{params:Promise.resolve({photoId:'pa'})});assert.equal(await blurred.text(),'blurred bytes');assert.match(blurred.headers.get('cache-control'),/no-store/);
 await approvals.updatePhotoApproval(env,'a',{viewerUserId:'b',allow:false});
 db.prepare("UPDATE profile_photos SET visibility='public' WHERE id='pa'").run();assert(await access());await assert.rejects(approvals.updatePhotoApproval(env,'a',{viewerUserId:'b',allow:true}),e=>e.status===400);
 db.prepare("UPDATE profile_photos SET visibility='approval_required' WHERE id='pa'").run();assert.equal(await access(),false);
 await approvals.updatePhotoApproval(env,'a',{viewerUserId:'b',allow:true});db.prepare("UPDATE profile_photos SET visibility='after_match' WHERE id='pa'").run();assert(await access());db.prepare("UPDATE profile_photos SET visibility='approval_required' WHERE id='pa'").run();assert(await access());
 // Privacy changes keep intentional grants, exactly as the web product does.
 for(const status of ['suspended','banned','deleted']){db.prepare("UPDATE users SET status=? WHERE id='b'").run(status);await assert.rejects(approvals.updatePhotoApproval(env,'a',{viewerUserId:'b',allow:true}),e=>e.status===403);assert.equal((await nativeRead()).status,403);db.prepare("UPDATE users SET status='active' WHERE id='b'").run();}
 db.prepare("INSERT INTO reports(id,reporter_id,reported_user_id,category) VALUES('r','a','b','other')").run();await assert.rejects(approvals.updatePhotoApproval(env,'a',{viewerUserId:'b',allow:true}),e=>e.status===403);assert.equal((await approvals.getPhotoApprovals(env,'a',null,10)).entries.length,0);db.prepare("DELETE FROM reports WHERE id='r'").run();
 await safety.performSafetyAction(env,'a',{targetUserId:'b',action:'unmatch'});assert.equal(await access(),false);assert.equal((await nativeRead()).status,404);await assert.rejects(approvals.updatePhotoApproval(env,'a',{viewerUserId:'b',allow:true}),e=>e.status===403);
 db.prepare("UPDATE photo_access SET revoked_at=NULL WHERE owner_user_id='a'").run();assert.equal(await access(),false);assert.equal((await nativeRead()).status,404);db.prepare("UPDATE photo_access SET revoked_at=1 WHERE owner_user_id='a'").run();db.prepare("UPDATE matches SET unmatched_at=NULL WHERE id='match-ab'").run();assert.equal(await access(),false);await approvals.updatePhotoApproval(env,'a',{viewerUserId:'b',allow:true});
 await safety.performSafetyAction(env,'b',{targetUserId:'a',action:'block'});assert.equal(await access(),false);assert.equal((await nativeRead()).status,404);await assert.rejects(approvals.updatePhotoApproval(env,'a',{viewerUserId:'b',allow:true}),e=>e.status===403);
 db.prepare("UPDATE photo_access SET revoked_at=NULL WHERE owner_user_id='a'").run();db.prepare("UPDATE matches SET unmatched_at=NULL WHERE id='match-ab'").run();assert.equal(await access(),false);assert.equal((await nativeRead()).status,404);
 const route=load('src/app/api/v1/photo-access/route.ts');session=null;assert.equal((await route.GET(new Request('http://localhost/api/v1/photo-access'))).status,401);session={user:{id:'a',name:'A',email:'a@example.test',emailVerified:true}};
 assert.equal((await route.PATCH(new Request('http://localhost/api/v1/photo-access',{method:'PATCH',headers:{'X-TUNU-Client':'native','Content-Type':'application/json'},body:'{bad'}))).status,400);
 assert.equal((await route.PATCH(new Request('http://localhost/api/v1/photo-access',{method:'PATCH',headers:{Origin:'https://attacker.test'},body:'{}'}))).status,403);
 for(const query of ['?owner=a','?limit=100','?limit=1&limit=2','?cursor=bad'])assert.equal((await route.GET(new Request('http://localhost/api/v1/photo-access'+query))).status,400);
 db.prepare("UPDATE users SET status='banned' WHERE id='a'").run();assert.equal((await route.GET(new Request('http://localhost/api/v1/photo-access'))).status,403);
 db.prepare("UPDATE users SET status='active' WHERE id='a'").run();
 for(let i=0;i<12;i++){account('p'+i);match('a','p'+i,'page'+i,i+10);}
 const firstPage=await approvals.getPhotoApprovals(env,'a',null,10),secondPage=await approvals.getPhotoApprovals(env,'a',firstPage.nextCursor,10);assert.equal(firstPage.entries.length,10);assert.equal(secondPage.entries.length,2);assert.equal(new Set([...firstPage.entries,...secondPage.entries].map(e=>e.member.id)).size,12);await assert.rejects(approvals.getPhotoApprovals(env,'b',firstPage.nextCursor,10),e=>e.status===400);
 // A safety change between preflight and INSERT must not create a grant.
 const prepare=env.DB.prepare;env.DB.prepare=function(sql){const result=prepare.call(this,sql);if(sql.startsWith('INSERT INTO photo_access')){const run=result.run;result.run=async()=>{db.prepare("INSERT INTO blocks(blocker_id,blocked_id) VALUES('p0','a')").run();return run.call(result);};}return result;};
 await assert.rejects(approvals.updatePhotoApproval(env,'a',{viewerUserId:'p0',allow:true}),e=>e.status===409);assert.equal(db.prepare("SELECT COUNT(*) n FROM photo_access WHERE owner_user_id='a' AND viewer_user_id='p0'").get().n,0);env.DB.prepare=prepare;
 assert.equal(notifications,0);console.log('PASS photo approval ownership, strict requests, duplicate/revoke, safety/unmatch/privacy, canonical pagination, account restrictions and authenticated original/legacy photo authorization');db.close();
}
main().catch(e=>{console.error(e);process.exitCode=1;});
