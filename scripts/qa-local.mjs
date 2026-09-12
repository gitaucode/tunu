import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
const dir='.wrangler/state/v3/d1/miniflare-D1DatabaseObject/';
const db=new DatabaseSync(dir+fs.readdirSync(dir).find(f=>f.endsWith('.sqlite')&&f!=='metadata.sqlite'),{readOnly:true});
const base='http://localhost:3000';
assert(!/"remote":\s*true/.test(fs.readFileSync('wrangler.jsonc','utf8')), 'QA requires local-only bindings');
const stamp=Date.now();
const accounts=[];
async function request(account,path,method='GET',body,expected=200){
 const headers={origin:base};if(account?.cookie)headers.cookie=account.cookie;
 if(body && !(body instanceof FormData))headers['content-type']='application/json';
 const r=await fetch(base+path,{method,headers,body:body instanceof FormData?body:body?JSON.stringify(body):undefined,redirect:'manual'});
 const text=await r.text();assert.equal(r.status,expected,`${method} ${path}: ${text.slice(0,300)}`);
 let data;try{data=JSON.parse(text)}catch{data=text}
 return {r,data,text};
}
async function signup(name){const a={name,email:`qa-${name.toLowerCase()}-${stamp}@example.test`,password:'Local-QA-only-2026!'};const {r,data}=await request(null,'/api/auth/sign-up/email','POST',a);a.cookie=r.headers.getSetCookie().map(x=>x.split(';')[0]).join('; ');a.id=data.user.id;accounts.push(a);console.log('PASS signup',name);return a;}
async function upload(a,visibility,onboarding=false,expected=200){const f=new FormData();f.append('photo',new Blob([fs.readFileSync('public/marketing/step-profile.webp')],{type:'image/webp'}),'qa-fixture.webp');f.append('visibility',visibility);return request(a,onboarding?'/api/onboarding/photo':'/api/profile/photos','POST',f,expected);}
const a=await signup('AliceQA'), b=await signup('BeaQA');
for(const u of [a,b]){
 await request(u,'/api/onboarding/profile','POST',{displayName:u.name,dateOfBirth:'1995-01-15',city:'Nairobi',countryCode:'KE',bio:'Local QA fixture profile for testing Violet journeys.',datingIntention:'dating',interests:['coffee','books','art']});
 await upload(u,'public',true);
 const p=await request(u,'/app/profile');u.primary=[...p.text.matchAll(/\/api\/photos\/([a-f0-9-]{36})/g)][0][1];
 console.log('PASS onboarding and profile',u.name);
}
fs.mkdirSync('.qa',{recursive:true});fs.writeFileSync('.qa/test-accounts.json',JSON.stringify(accounts));
for(const path of ['/app/discover','/app/likes','/app/matches','/app/messages','/app/profile','/app/settings'])await request(a,path);
console.log('PASS all app pages');
for(const v of ['after_match','approval_required','approval_required']){const {data}=await upload(a,v);a[v==='after_match'?'matchPhoto':a.private1?'private2':'private1']=data.photoId;}
await upload(a,'public');await upload(a,'public');await upload(a,'public',false,400);console.log('PASS six-photo maximum');
for(const id of [a.matchPhoto,a.private1,a.private2]){const {r}=await request(b,`/api/photos/${id}`);assert.match(r.headers.get('content-type'),/svg/);}
console.log('PASS all private photos protected before match');
await request(a,'/api/profile/prompts','PUT',{prompts:[{promptKey:'perfect_sunday',answer:'Bookshops and coffee'}]});
await request(a,'/api/profile/prompts','PUT',{prompts:['perfect_sunday','green_flag','quickest_way','together_if'].map(promptKey=>({promptKey,answer:'QA answer'}))},400);
assert.match((await request(a,'/app/profile')).text,/Bookshops and coffee/);console.log('PASS prompts persist and limit');
await request(a,'/api/profile','PATCH',{latitude:-1.28,longitude:36.82});await request(a,'/api/profile','PATCH',{city:'Mombasa'});
assert.match((await request(a,'/app/discover')).text,/City-based|City-based discovery|city-based/i);assert.equal(db.prepare('SELECT latitude FROM profiles WHERE user_id=?').get(a.id).latitude,null);console.log('PASS city change clears coordinates');
await request(a,'/api/profile','PATCH',{city:'Nairobi'});
await request(a,'/api/discovery/action','POST',{targetUserId:b.id,action:'like'});
assert.match((await request(b,'/app/likes')).text,/AliceQA/);
const match=await request(b,'/api/discovery/action','POST',{targetUserId:a.id,action:'like'});assert.equal(match.data.matched,true);a.conversationId=match.data.conversationId;
console.log('PASS like → likes → match');
assert.match((await request(b,`/api/photos/${a.matchPhoto}`)).r.headers.get('content-type'),/webp/);
await request(a,'/api/photo-access','PATCH',{viewerUserId:b.id,allow:true});
for(const id of [a.private1,a.private2])assert.match((await request(b,`/api/photos/${id}`)).r.headers.get('content-type'),/webp/);
await request(a,'/api/photo-access','PATCH',{viewerUserId:b.id,allow:false});
for(const id of [a.private1,a.private2])assert.match((await request(b,`/api/photos/${id}`)).r.headers.get('content-type'),/svg/);
console.log('PASS match photos and multiple approval photos grant/revoke');
await request(a,`/api/messages/${a.conversationId}`,'POST',{body:'QA hello from Alice'});
assert.match((await request(b,`/app/messages?conversation=${a.conversationId}`)).text,/QA hello from Alice/);
await request(b,`/api/messages/${a.conversationId}`,'POST',{body:'QA hello back from Bea'});
await request(b,`/api/messages/${a.conversationId}`,'PATCH');
assert.equal(db.prepare('SELECT COUNT(*) n FROM messages WHERE conversation_id=? AND sender_id=? AND read_at IS NULL').get(a.conversationId,a.id).n,0);
assert.equal(db.prepare("SELECT COUNT(*) n FROM notifications WHERE user_id=? AND type='message' AND read_at IS NULL").get(b.id).n,0);
console.log('PASS messages both directions and read/notification state');
await request(a,'/api/safety','POST',{targetUserId:b.id,action:'report',category:'other',details:'Local QA report fixture',conversationId:a.conversationId});
await request(a,'/api/photo-access','PATCH',{viewerUserId:b.id,allow:true});
await request(a,'/api/safety','POST',{targetUserId:b.id,action:'unmatch'});
for(const id of [a.matchPhoto,a.private1,a.private2])assert.match((await request(b,`/api/photos/${id}`)).r.headers.get('content-type'),/svg/);
await request(a,`/api/messages/${a.conversationId}`,'POST',{body:'Must fail after unmatch'},404);
console.log('PASS report, unmatch and private access revocation');
await request(a,'/api/safety','POST',{targetUserId:b.id,action:'block'});
await request(b,`/api/photos/${a.primary}`,'GET',undefined,404);
console.log('PASS blocked public photo denied');
assert.equal(db.prepare('SELECT COUNT(*) n FROM reports WHERE reporter_id=? AND reported_user_id=?').get(a.id,b.id).n,1);
await request(a,'/api/auth/sign-out','POST',{});
await request(a,'/api/profile','PATCH',{city:'Nairobi'},401);
console.log('PASS sign out');
fs.writeFileSync('.qa/test-accounts.json',JSON.stringify(accounts));
console.log('QA COMPLETE');
