const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {DatabaseSync}=require('node:sqlite'),{transformSync}=require('esbuild');
function harness(){
 const db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys=ON');
 for(const f of fs.readdirSync('migrations').filter(f=>f.endsWith('.sql')).sort())db.exec(fs.readFileSync('migrations/'+f,'utf8'));
 let session=null,failPhoto=false,failBatch=false,billingFail=false,remoteStatus='active';
 const deleted=[],billing=[],authOptions=[],cache={};
 const env={PROFILE_PHOTOS:{async delete(key){deleted.push(key);if(failPhoto&&key.endsWith('blur'))throw Error('private-storage-detail');}},DB:{
  prepare(sql){let args=[];return{bind(...v){args=v;return this;},async first(){return db.prepare(sql).get(...args)||null;},async all(){return{results:db.prepare(sql).all(...args)};},async run(){return this.execute();},execute(){return db.prepare(sql).run(...args);}};},
  async batch(statements){db.exec('BEGIN');try{const results=statements.map((s,i)=>{if(failBatch&&i===1)throw Error('private-db-detail');return s.execute();});db.exec('COMMIT');return results;}catch(e){db.exec('ROLLBACK');throw e;}}
 }};
 const overrides={
  'next/server':{NextResponse:{json:(body,init)=>Response.json(body,init)}},
  '@/lib/auth':{getAuth:async()=>({api:{getSession:async options=>{authOptions.push(options);return session;},signOut:async()=>new Response(null,{headers:{'Set-Cookie':'test-session=; Max-Age=0; HttpOnly'}})}})},
  '@/lib/cloudflare':{getCloudflareEnv:async()=>env},
  '@/lib/paystack':{fetchPaystackSubscription:async()=>{billing.push('fetch');if(billingFail)throw Error('private-provider-detail');return{data:{status:remoteStatus,email_token:'fixture-token'}};},disablePaystackSubscription:async()=>{billing.push('cancel');if(billingFail)throw Error('private-provider-detail');remoteStatus='cancelled';}}
 };
 function load(file){if(cache[file])return cache[file];const m={exports:{}};vm.runInNewContext(transformSync(fs.readFileSync(file,'utf8'),{loader:'ts',format:'cjs',target:'es2022'}).code,{module:m,exports:m.exports,require:name=>overrides[name]||(name.startsWith('@/')?load('src/'+name.slice(2)+'.ts'):require(name)),Response,Request,Headers,URL,Set,Promise,Error,console});return cache[file]=m.exports;}
 function account(id){db.prepare('INSERT INTO users(id,email) VALUES(?,?)').run(id,id+'@example.invalid');db.prepare('INSERT INTO "user"(id,name,email,"emailVerified","createdAt","updatedAt") VALUES(?,?,?,1,0,0)').run(id,id,id+'@example.invalid');db.prepare("INSERT INTO profiles(user_id,display_name,date_of_birth) VALUES(?,?,'1995-01-01')").run(id,id);db.prepare('INSERT INTO session(id,"expiresAt",token,"createdAt","updatedAt","userId") VALUES(?,9999999999999,?,0,0,?)').run(id+'session',id+'token',id);db.prepare('INSERT INTO account(id,"accountId","providerId","userId","createdAt","updatedAt") VALUES(?,?,?, ?,0,0)').run(id+'oauth',id,'google',id);}
 const request=(body={confirmation:'DELETE'},headers={'X-TUNU-Client':'native'})=>new Request('https://jointunu.com/api/v1/account',{method:'DELETE',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(body)});
 return{db,env,account,request,deleted,billing,authOptions,native:load('src/app/api/v1/account/route.ts'),web:load('src/app/api/account/route.ts'),auth:load('src/lib/api-v1-request.ts'),session:id=>session=id?{user:{id}}:null,photosFail:v=>failPhoto=v,batchFail:v=>failBatch=v,billingFail:v=>billingFail=v,remote:v=>remoteStatus=v};
}
async function main(){
 const h=harness(),{db}=h;h.account('a');h.account('b');
 assert.equal((await h.native.DELETE(h.request())).status,401);h.session('a');
 for(const body of [null,{},[],{confirmation:'delete'},{confirmation:'DELETE',userId:'b'}])assert.equal((await h.native.DELETE(h.request(body))).status,400);
 for(const headers of [{},{Origin:'https://evil.invalid'},{'X-TUNU-Client':'native','sec-fetch-site':'cross-site'}])assert.equal((await h.native.DELETE(h.request(undefined,headers))).status,403);
 assert.equal(h.deleted.length,0);assert.equal(h.billing.length,0);assert(h.authOptions.every(o=>o.query.disableCookieCache===true));
 db.exec(`INSERT INTO profile_photos(id,user_id,r2_key,blurred_r2_key,thumbnail_r2_key) VALUES('ap','a','a-original','a-blur','a-thumb'),('bp','b','b-original','b-blur',NULL);
 INSERT INTO matches(id,user_a_id,user_b_id) VALUES('match','a','b');
 INSERT INTO conversations(id,match_id) VALUES('conversation','match');
 INSERT INTO messages(id,conversation_id,sender_id,body) VALUES('message','conversation','b','fixture');
 INSERT INTO photo_access(owner_user_id,viewer_user_id) VALUES('a','b');
 INSERT INTO onboarding_drafts(user_id,answers_json,step,updated_at) VALUES('a','{}',0,0);
 INSERT INTO notifications(id,user_id,type) VALUES('notice','a','match');
 INSERT INTO verification(id,identifier,value,"expiresAt") VALUES('own','a@example.invalid','opaque',0),('reset','reset-password:opaque','a',0),('other','b@example.invalid','other',0);`);
 h.photosFail(true);let r=await h.native.DELETE(h.request());assert.equal(r.status,503);assert(!JSON.stringify(await r.json()).includes('private-'));assert(db.prepare("SELECT id FROM users WHERE id='a'").get());assert.equal(db.prepare('SELECT count(*) n FROM session').get().n,2);
 h.photosFail(false);h.batchFail(true);r=await h.native.DELETE(h.request());assert.equal(r.status,503);assert(db.prepare("SELECT id FROM users WHERE id='a'").get());assert.equal(db.prepare('SELECT count(*) n FROM verification').get().n,3,'Failed batch rolls back verification cleanup');h.batchFail(false);
 r=await h.native.DELETE(h.request());assert.equal(r.status,200);assert.deepEqual((await r.json()).data,{deleted:true,userId:'a'});assert.match(r.headers.get('cache-control'),/no-store/);
 for(const table of ['users','user','session','account'])assert.equal(db.prepare('SELECT count(*) n FROM "'+table+'"').get().n,1);
 for(const table of ['matches','conversations','messages','photo_access','onboarding_drafts','notifications'])assert.equal(db.prepare('SELECT count(*) n FROM '+table).get().n,0);
 assert.equal(db.prepare('SELECT id FROM profile_photos').get().id,'bp');assert.equal(db.prepare('SELECT id FROM verification').get().id,'other');assert.deepEqual([...new Set(h.deleted)].sort(),['a-blur','a-original','a-thumb']);
 assert.equal((await h.auth.authenticateApiV1Request(h.request())).response.status,401,'Cached deleted identities cannot access native data');db.close();
 for(const remote of ['active','cancelled']){const b=harness();b.account('a');b.session('a');b.db.exec("INSERT INTO billing_subscriptions(user_id,subscription_code,status) VALUES('a','fixture-code','active')");b.remote(remote);b.billingFail(true);assert.equal((await b.native.DELETE(b.request())).status,502);assert(b.db.prepare('SELECT id FROM users').get());assert.equal(b.deleted.length,0);b.billingFail(false);assert.equal((await b.native.DELETE(b.request())).status,200);assert.equal(b.billing.filter(x=>x==='cancel').length,remote==='active'?1:0);b.db.close();}
 {const b=harness();b.account('a');b.session('a');b.db.exec("UPDATE users SET status='suspended'");assert.equal((await b.native.DELETE(b.request())).status,200);b.db.close();}
 {const b=harness();b.account('a');b.session('a');assert.equal((await b.web.DELETE(b.request(null,{Origin:'https://jointunu.com'}))).status,400);const r=await b.web.DELETE(b.request({confirmation:'delete'},{Origin:'https://jointunu.com'}));assert.equal(r.status,200);assert.match(r.headers.get('set-cookie'),/Max-Age=0/);assert(b.authOptions.every(o=>o.query.disableCookieCache));b.db.close();}
 console.log('PASS disposable SQL account deletion: fresh auth/self-only confirmation, CSRF, cascade isolation, photo/DB retry, billing failure/cancellation, restricted access, stale-session rejection and web cookie cleanup');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
