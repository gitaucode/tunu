const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { DatabaseSync } = require('node:sqlite');
const { transformSync } = require('esbuild');
const { webcrypto } = require('node:crypto');
const realJose = require('jose');

function harness() {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys=ON');
  for (const file of fs.readdirSync('migrations').filter(f => f.endsWith('.sql')).sort()) db.exec(fs.readFileSync('migrations/' + file, 'utf8'));
  for (const id of ['alice', 'bob']) {
    db.prepare('INSERT INTO "user"(id,name,email,"createdAt","updatedAt") VALUES(?,?,?,?,?)').run(id,id,id+'@example.invalid',Date.now(),Date.now());
    db.prepare('INSERT INTO users(id,email) VALUES(?,?)').run(id,id+'@example.invalid');
    db.prepare('INSERT INTO session(id,token,"userId","expiresAt","createdAt","updatedAt") VALUES(?,?,?,?,?,?)').run(id+'-session',id+'-token',id,Date.now()+86400000,Date.now(),Date.now());
  }
  const env = { GOOGLE_PLAY_SERVICE_ACCOUNT_JSON: JSON.stringify({ client_email:'fixture@example.invalid',private_key:'fixture' }), GOOGLE_PLAY_BILLING_ENABLED:'true', DB: {
    prepare(sql) { let args=[]; return { bind(...values) { args=values; return this; }, async first() { return db.prepare(sql).get(...args)||null; }, async all() { return {results:db.prepare(sql).all(...args)}; }, async run() { return db.prepare(sql).run(...args); } }; },
  } };
  let remote, networkFailure=false, userId='alice', mutationDenied=false, oidcPublicKey;
  const calls=[], reports=[];
  const jose = { importPKCS8:async()=>({}), SignJWT:class { setProtectedHeader(){return this;} setIssuer(){return this;} setAudience(){return this;} setIssuedAt(){return this;} setExpirationTime(){return this;} async sign(){return 'fixture-jwt';} } };
  jose.createRemoteJWKSet=()=>async()=>oidcPublicKey;
  jose.jwtVerify=realJose.jwtVerify;
  const modules={};
  const load = file => {
    if(modules[file]) return modules[file];
    const module={exports:{}};
    vm.runInNewContext(transformSync(fs.readFileSync(file,'utf8'),{loader:'ts',format:'cjs',target:'es2022'}).code, {
      module,exports:module.exports,crypto:webcrypto,TextEncoder,Date,URL,URLSearchParams,AbortSignal,Response,Error,console,atob,
      fetch:async(url,init={})=>{
        calls.push({url,init}); if(networkFailure)throw Error('private-provider-detail');
        if(url==='https://oauth2.googleapis.com/token')return Response.json({access_token:'fixture-oauth',expires_in:3600});
        if(url.includes(':acknowledge') || url.includes(':cancel'))return new Response(null,{status:204});
        if(url==='https://exp.host/--/api/v2/push/send'){reports.push(JSON.parse(init.body));return Response.json({data:[{status:'error',details:{error:'DeviceNotRegistered'}}]});}
        return Response.json(remote);
      },
      require:name=>{
        if(name==='jose')return jose;
        if(name==='zod')return require('zod');
        if(name==='@/lib/cloudflare')return{getCloudflareEnv:async()=>env};
        if(name==='@/lib/api-v1')return {apiV1Error:(code,message,status)=>Response.json({error:{code,message}},{status}),apiV1Success:data=>Response.json({data})};
        if(name==='@/lib/api-v1-request')return {authenticateApiV1Request:async()=>userId?{ok:true,session:{user:{id:userId},session:{id:userId+'-session'}},env}:{ok:false,response:new Response(null,{status:401})},rejectApiV1Mutation:()=>mutationDenied?new Response(null,{status:403}):null};
        if(name.startsWith('@/lib/'))return load('src/lib/'+name.slice(6)+'.ts');
        throw Error(name);
      },
    });
    modules[file]=module.exports;return module.exports;
  };
  return {db,env,calls,reports,load,remote:value=>remote=value,fail:value=>networkFailure=value,user:value=>userId=value,deny:value=>mutationDenied=value,oidcKey:value=>oidcPublicKey=value};
}

async function main() {
  const h=harness(), play=h.load('src/lib/google-play.ts'), route=h.load('src/app/api/v1/billing/google-play/route.ts');
  const accountId=await play.playAccountId('alice');
  const subscription=(state='SUBSCRIPTION_STATE_ACTIVE')=>({ subscriptionState:state, acknowledgementState:'ACKNOWLEDGEMENT_STATE_PENDING', externalAccountIdentifiers:{obfuscatedExternalAccountId:accountId},lineItems:[{productId:'tunu_plus',offerDetails:{basePlanId:'monthly'},expiryTime:new Date(Date.now()+86400000).toISOString(),autoRenewingPlan:{autoRenewEnabled:true}}] });
  h.remote(subscription());
  const request=body=>new Request('https://jointunu.com/api/v1/billing/google-play',{method:'POST',body:JSON.stringify(body)});
  const config=await (await route.GET(new Request('https://jointunu.com'))).json();
  assert.equal(config.data.accountId,accountId);assert.equal(config.data.productId,'tunu_plus');assert.equal(config.data.enabled,true);
  assert.notEqual(accountId,'alice');assert.equal(accountId.length,64);
  assert.equal((await route.POST(request({purchaseToken:'fixture-token-1',userId:'bob'}))).status,400);
  h.user(null);assert.equal((await route.POST(request({purchaseToken:'fixture-token-1'}))).status,401);h.user('alice');
  h.deny(true);assert.equal((await route.POST(request({purchaseToken:'fixture-token-1'}))).status,403);h.deny(false);
  assert.equal((await route.POST(request({purchaseToken:'fixture-token-1'}))).status,200);
  const initial=h.db.prepare('SELECT * FROM google_play_subscriptions').get();assert.equal(initial.user_id,'alice');assert(initial.expires_at>Date.now()/1000);
  const status=h.load('src/lib/tunu-plus.ts');
  assert.equal((await status.getTunuPlusStatus(h.env,'alice')).source,'paid');
  assert(h.calls.some(c=>c.url.includes(':acknowledge')));
  await play.syncPlayPurchase(h.env,'alice','fixture-token-1');assert.equal(h.db.prepare('SELECT COUNT(*) AS n FROM google_play_subscriptions').get().n,1);
  assert.equal(h.db.prepare('SELECT expires_at FROM google_play_subscriptions').get().expires_at,initial.expires_at,'Retries do not extend expiry');
  h.user('bob');assert.equal((await route.POST(request({purchaseToken:'fixture-token-1'}))).status,409);h.user('alice');
  h.remote({...subscription(),lineItems:[{...subscription().lineItems[0],productId:'other'}]});await assert.rejects(play.syncPlayPurchase(h.env,'alice','bad-product-token'),e=>e.code==='PURCHASE_INVALID');
  for(const state of ['SUBSCRIPTION_STATE_PENDING','SUBSCRIPTION_STATE_ON_HOLD','SUBSCRIPTION_STATE_PAUSED','SUBSCRIPTION_STATE_EXPIRED']){
    h.remote(subscription(state));const count=h.calls.filter(c=>c.url.includes(':acknowledge')).length;
    assert.equal((await play.syncPlayPurchase(h.env,'alice','fixture-token-1')).active,false);
    assert.equal(h.db.prepare('SELECT expires_at FROM google_play_subscriptions').get().expires_at,0);
    assert.equal(h.calls.filter(c=>c.url.includes(':acknowledge')).length,count,'Inactive purchases are not acknowledged');
    assert.equal((await status.getTunuPlusStatus(h.env,'alice')).active,false,'All shared entitlement reads lose inactive store access');
  }
  h.db.prepare("INSERT INTO tunu_plus_entitlements(user_id,plus_until,last_source) VALUES('alice',unixepoch()+172800,'referral')").run();
  assert.equal((await status.getTunuPlusStatus(h.env,'alice')).source,'referral','A Play refund never removes another valid entitlement');
  h.db.prepare("DELETE FROM tunu_plus_entitlements WHERE user_id='alice'").run();
  for(const state of ['SUBSCRIPTION_STATE_ACTIVE','SUBSCRIPTION_STATE_IN_GRACE_PERIOD','SUBSCRIPTION_STATE_CANCELED']){
    h.remote(subscription(state));assert.equal((await play.syncPlayPurchase(h.env,'alice','fixture-token-1')).active,true);
  }
  h.remote({...subscription(),linkedPurchaseToken:'fixture-token-1'});await play.syncPlayPurchase(h.env,'alice','fixture-token-2');
  assert.equal(h.db.prepare("SELECT expires_at FROM google_play_subscriptions WHERE purchase_token='fixture-token-1'").get().expires_at,0);
  h.remote(subscription());await play.syncPlayNotification(h.env,'deferred-purchase-token');
  assert.equal(h.db.prepare("SELECT user_id FROM google_play_subscriptions WHERE purchase_token='deferred-purchase-token'").get().user_id,'alice','RTDN claims verified deferred purchases through the registered obfuscated account');
  h.fail(true);const failed=await route.POST(request({purchaseToken:'fixture-token-2'}));assert.equal(failed.status,503);assert(!JSON.stringify(await failed.json()).includes('private-provider-detail'));h.fail(false);
  await play.cancelPlaySubscriptions(h.env,'alice');assert(h.calls.some(c=>c.url.includes(':cancel')&&JSON.parse(c.init.body).cancellationContext.cancellationType==='DEVELOPER_REQUESTED_STOP_PAYMENTS'));
  h.db.prepare("DELETE FROM users WHERE id='alice'").run();assert.equal(h.db.prepare("SELECT user_id FROM google_play_subscriptions LIMIT 1").get().user_id,null);
  await assert.rejects(play.syncPlayPurchase(h.env,'bob','fixture-token-2'),e=>e.code==='PURCHASE_ACCOUNT_MISMATCH');
  h.db.close();

  const p=harness(), push=p.load('src/lib/native-push.ts');
  p.db.prepare('INSERT INTO native_push_tokens(token,user_id,session_id) VALUES(?,?,?)').run('ExpoPushToken[fixture]','alice','alice-session');
  await push.sendNativePush(p.env,'bob','conversation');assert.equal(p.reports.length,0,'No cross-account delivery');
  await push.sendNativePush(p.env,'alice','conversation');assert.equal(p.reports.length,1);assert.equal(p.reports[0][0].body,'You have a new message.');
  assert(!JSON.stringify(p.reports).includes('@example.invalid'));assert.equal(p.db.prepare('SELECT COUNT(*) n FROM native_push_tokens').get().n,0,'Dead device is removed');
  p.db.prepare('INSERT INTO native_push_tokens(token,user_id,session_id) VALUES(?,?,?)').run('ExpoPushToken[fixture]','alice','alice-session');
  p.db.prepare('UPDATE session SET expiresAt=0').run();await push.sendNativePush(p.env,'alice','conversation');assert.equal(p.reports.length,1,'Expired sessions cannot receive push');
  p.db.prepare('UPDATE session SET expiresAt=?').run(new Date(Date.now()-86400000).toISOString());await push.sendNativePush(p.env,'alice','conversation');assert.equal(p.reports.length,1,'Expired Better Auth ISO dates cannot receive push');
  p.db.prepare('UPDATE session SET expiresAt=?').run(new Date(Date.now()+86400000).toISOString());await push.sendNativePush(p.env,'alice','conversation');assert.equal(p.reports.length,2,'Live Better Auth ISO dates receive push');
  p.db.prepare('INSERT INTO native_push_tokens(token,user_id,session_id) VALUES(?,?,?)').run('ExpoPushToken[fixture]','alice','alice-session');  await push.sendNativePush(p.env,'alice','conversation','match');assert.deepEqual({...p.reports[2][0],to:undefined},{to:undefined,title:'TUNU',body:'You have a new match.',sound:'default',channelId:'activity',data:{type:'match',conversationId:'conversation'},ttl:3600},'Match push opens its conversation');
  p.db.prepare('INSERT INTO native_push_tokens(token,user_id,session_id) VALUES(?,?,?)').run('ExpoPushToken[fixture]','alice','alice-session');  await push.sendNativePush(p.env,'alice',undefined,'like');assert.equal(p.reports[3][0].body,'Someone likes you.');assert.deepEqual({...p.reports[3][0].data},{type:'like'},'Like push carries no member detail');
  p.db.prepare('INSERT INTO native_push_tokens(token,user_id,session_id) VALUES(?,?,?)').run('ExpoPushToken[fixture]','alice','alice-session');  await push.sendNativePush(p.env,'alice',undefined,'introduction');assert.equal(p.reports[4][0].body,'Someone sent you an introduction.');assert.equal(p.reports[4][0].data.type,'introduction');
  p.db.prepare("DELETE FROM session WHERE id='alice-session'").run();assert.equal(p.db.prepare('SELECT COUNT(*) n FROM native_push_tokens').get().n,0,'Sign out cascades token revocation');
  p.db.close();

  const w=harness(), keys=await realJose.generateKeyPair('RS256');w.oidcKey(keys.publicKey);
  w.env.GOOGLE_PLAY_PUBSUB_EMAIL='push@example.invalid';w.env.APP_URL='https://jointunu.com';
  const webhook=w.load('src/app/api/webhooks/google-play/route.ts');
  const audience='https://jointunu.com/api/webhooks/google-play';
  const signed=async({email='push@example.invalid',verified=true,aud=audience,exp='5m'}={})=>new realJose.SignJWT({email,email_verified:verified}).setProtectedHeader({alg:'RS256'}).setIssuer('https://accounts.google.com').setAudience(aud).setIssuedAt().setExpirationTime(exp).sign(keys.privateKey);
  const event={packageName:'com.jointunu.app',testNotification:{}};
  const notification=(token,data=event)=>new Request(audience,{method:'POST',headers:token?{authorization:'Bearer '+token}:{},body:JSON.stringify({message:{data:Buffer.from(JSON.stringify(data)).toString('base64')}})});
  assert.equal((await webhook.POST(notification(null))).status,401);
  assert.equal((await webhook.POST(notification('forged'))).status,401);
  assert.equal((await webhook.POST(notification(await signed({aud:'https://other.invalid'})))).status,401);
  assert.equal((await webhook.POST(notification(await signed({email:'attacker@example.invalid'})))).status,403);
  assert.equal((await webhook.POST(notification(await signed({verified:false})))).status,403);
  assert.equal((await webhook.POST(notification(await signed({exp:Math.floor(Date.now()/1000)-60})))).status,401);
  const oidc=await signed();assert.equal((await webhook.POST(notification(oidc,{packageName:'other',testNotification:{}}))).status,400);
  assert.equal((await webhook.POST(notification(oidc))).status,204);
  w.db.close();
  console.log('PASS Google Play: authenticated ownership, strict inputs, product/base plan, acknowledgement, idempotency, pending/grace/hold/pause/refund states, replacement, deferred RTDN, cancellation, deleted-account isolation; native push session/privacy/dead-device checks');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
