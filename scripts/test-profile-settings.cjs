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
 const profile=load('src/lib/services/profile-settings.ts'),photos=load('src/lib/services/profile-photos.ts'),messaging=load('src/lib/services/messaging.ts'),attrs=load('src/lib/profile-attributes.ts');
 account('a');account('b');match('a','b','ab');session={user:{id:'a',name:'a',email:'a@example.test',emailVerified:true}};
 await profile.updateProfile(env,'a',{displayName:'  Alice  ',bio:'A canonical profile biography for regression.',city:'Nairobi'});
 assert.equal(db.prepare("SELECT display_name FROM profiles WHERE user_id='a'").get().display_name,'Alice');assert.equal(db.prepare("SELECT display_name FROM profiles WHERE user_id='b'").get().display_name,'b');
 for(const input of [{userId:'b',bio:'A biography with valid length'},{dateOfBirth:'1999-01-01'},{countryCode:'US'},{displayName:'x'},{bio:'short'},{city:''},{isDiscoverable:'yes'},{latitude:1},{latitude:91,longitude:2},{structuredProfile:{unknown:1}},null,{}])await assert.rejects(profile.updateProfile(env,'a',input),e=>e.status===400);
 await profile.updateProfile(env,'a',{latitude:-1.28,longitude:36.8});await profile.updateProfile(env,'a',{city:'Mombasa'});assert.equal(db.prepare("SELECT latitude FROM profiles WHERE user_id='a'").get().latitude,null);
 const interests=[...attrs.PROFILE_ATTRIBUTE_IDS.interests].slice(0,5);await profile.updateProfile(env,'a',{interests});assert.equal(db.prepare("SELECT COUNT(*) n FROM profile_interests WHERE user_id='a'").get().n,5);
 for(const list of [interests.slice(0,4),[...interests,interests[0]],[...interests,'unknown'],[...attrs.PROFILE_ATTRIBUTE_IDS.interests].slice(0,9)])await assert.rejects(profile.updateProfile(env,'a',{interests:list}),e=>e.status===400);
 const details={datingIntentions:[[...attrs.PROFILE_ATTRIBUTE_IDS.datingIntentions][0]],relationshipStyles:[[...attrs.PROFILE_ATTRIBUTE_IDS.relationshipStyles][0]],orientation:[...attrs.PROFILE_ATTRIBUTE_IDS.orientations][0],showOrientation:false,showZodiac:false,drinking:[...attrs.PROFILE_ATTRIBUTE_IDS.drinking][0],smoking:[...attrs.PROFILE_ATTRIBUTE_IDS.smoking][0],activityLevel:[...attrs.PROFILE_ATTRIBUTE_IDS.activity][0],pets:[[...attrs.PROFILE_ATTRIBUTE_IDS.pets][0]],childrenStatus:[...attrs.PROFILE_ATTRIBUTE_IDS.children][0],familyPlans:[...attrs.PROFILE_ATTRIBUTE_IDS.familyPlans][0],languages:[[...attrs.PROFILE_ATTRIBUTE_IDS.languages][0]],datingPrivacy:[...attrs.PROFILE_ATTRIBUTE_IDS.datingPrivacy][0]};
 await profile.updateProfile(env,'a',{structuredProfile:details});assert.equal(db.prepare("SELECT show_orientation FROM profile_attributes WHERE user_id='a'").get().show_orientation,0);
 const promptKeys=[...load('src/lib/profile-prompts.ts').PROFILE_PROMPTS].slice(0,3).map(([id])=>id),promptValues=promptKeys.map(promptKey=>({promptKey,answer:'A real answer'}));
 await profile.updatePrompts(env,'a',{prompts:promptValues});assert.equal(db.prepare("SELECT COUNT(*) n FROM profile_prompts WHERE user_id='a'").get().n,3);
 for(const input of [{prompts:[]},{prompts:[promptValues[0],promptValues[0]]},{prompts:[...promptValues,{promptKey:'invalid',answer:'answer'}]},{prompts:[{...promptValues[0],answer:'x'},promptValues[1]]},{prompts:promptValues,userId:'b'}])await assert.rejects(profile.updatePrompts(env,'a',input),e=>e.status===400);
 console.log('PASS ownership/strict whitelist, birthday/country read-only, text limits, city-coordinate clearing, interests, structured identity visibility and 2–3 distinct prompts');
 const pref={minAge:25,maxAge:35,maxDistanceKm:12,showPrivatePhotoProfiles:false};await profile.updatePreferences(env,'a',pref);
 for(const input of [{...pref,minAge:17},{...pref,maxAge:24},{...pref,maxDistanceKm:501},{...pref,plusInterestId:'unknown'},{...pref,userId:'b'}])await assert.rejects(profile.updatePreferences(env,'a',input),e=>e.status===400);
 for(const advanced of [{plusVerifiedOnly:true},{plusNewMembersOnly:true},{plusCompleteProfilesOnly:true},{plusInterestId:interests[0]},{plusIntention:details.datingIntentions[0]}])await assert.rejects(profile.updatePreferences(env,'a',{...pref,...advanced}),e=>e.status===403);
 await assert.rejects(profile.updateProfile(env,'a',{incognitoMode:true}),e=>e.status===403);
 db.prepare("INSERT INTO tunu_plus_entitlements(user_id,plus_until,last_source,updated_at) VALUES('a',?,'admin',0)").run(Math.floor(Date.now()/1000)+1000);
 await profile.updatePreferences(env,'a',{...pref,plusVerifiedOnly:true,plusInterestId:interests[0]});await profile.updateProfile(env,'a',{incognitoMode:true});assert.equal((await profile.getProfileSettings(env,session)).preferences.plusVerifiedOnly,true);
 db.prepare("UPDATE tunu_plus_entitlements SET plus_until=1 WHERE user_id='a'").run();assert.equal((await profile.getProfileSettings(env,session)).preferences.plusVerifiedOnly,false);await profile.updateProfile(env,'a',{incognitoMode:false});
 await profile.updateProfile(env,'a',{isDiscoverable:false,showDistance:false,allowIntroductions:true});assert.equal((await profile.getProfileSettings(env,session)).current.profile.settings.isDiscoverable,false);assert.equal((await messaging.requireConversation(env,'a','ab')).id,'ab');await profile.updateProfile(env,'a',{isDiscoverable:true});
 console.log('PASS ordinary preference bounds, all five free-vs-active-Plus gates, expiry masking, Incognito gating and hide/show without ending chat');
 function form(){const data=new FormData();data.append('photo',new File([new Uint8Array([255,216,255,224,1,2,3])],'profile.jpg',{type:'image/jpeg'}));return data;}
 const first=await photos.saveProfilePhoto(env,'a',form()),second=await photos.saveProfilePhoto(env,'a',form());assert.equal(objects.size,4);
 await assert.rejects(photos.patchProfilePhoto(env,'b',first.photoId,{visibility:'public'}),e=>e.status===404);await assert.rejects(photos.removeProfilePhoto(env,'b',first.photoId),e=>e.status===404);await assert.rejects(photos.saveProfilePhoto(env,'b',form(),first.photoId),e=>e.status===404);
 await photos.reorderProfilePhotos(env,'a',{photoIds:[second.photoId,first.photoId]});assert.equal(db.prepare("SELECT id FROM profile_photos WHERE user_id='a' AND is_primary=1").get().id,second.photoId);
 for(const ids of [[first.photoId],[first.photoId,first.photoId],['foreign',first.photoId]])await assert.rejects(photos.reorderProfilePhotos(env,'a',{photoIds:ids}),e=>e.status===400);
 await photos.patchProfilePhoto(env,'a',first.photoId,{visibility:'approval_required'});await profile.updateProfile(env,'a',{photoVisibility:'after_match'});assert.equal(db.prepare("SELECT COUNT(*) n FROM profile_photos WHERE visibility='after_match'").get().n,2);
 const beforeKey=db.prepare('SELECT r2_key FROM profile_photos WHERE id=?').get(first.photoId).r2_key;
 failPut=true;await assert.rejects(photos.saveProfilePhoto(env,'a',form(),first.photoId));failPut=false;assert.equal(objects.size,4);assert(objects.has(beforeKey));
 failWrite=true;await assert.rejects(photos.saveProfilePhoto(env,'a',form(),first.photoId));assert.equal(objects.size,4);assert.equal(db.prepare('SELECT r2_key FROM profile_photos WHERE id=?').get(first.photoId).r2_key,beforeKey);
 await photos.saveProfilePhoto(env,'a',form(),first.photoId);assert(!objects.has(beforeKey));assert.equal(objects.size,4);assert.equal(db.prepare('SELECT visibility FROM profile_photos WHERE id=?').get(first.photoId).visibility,'after_match');
 const preservedKey=db.prepare("SELECT r2_key FROM profile_photos WHERE id=?").get(first.photoId).r2_key;beforeBatch=()=>db.prepare("UPDATE profile_photos SET r2_key='concurrent-replacement' WHERE id=?").run(first.photoId);await assert.rejects(photos.removeProfilePhoto(env,'a',first.photoId),e=>e.status===409);assert.equal(db.prepare("SELECT COUNT(*) n FROM profile_photos WHERE user_id='a'").get().n,2);db.prepare("UPDATE profile_photos SET r2_key=? WHERE id=?").run(preservedKey,first.photoId);
 const originalPut=env.PROFILE_PHOTOS.put;let privacyChanged=false;env.PROFILE_PHOTOS.put=async(...args)=>{if(!privacyChanged){privacyChanged=true;db.prepare("UPDATE profile_photos SET visibility='approval_required' WHERE user_id='a' AND is_primary=1").run();}return originalPut(...args);};const inherited=await photos.saveProfilePhoto(env,'a',form());env.PROFILE_PHOTOS.put=originalPut;assert.equal(db.prepare("SELECT visibility FROM profile_photos WHERE id=?").get(inherited.photoId).visibility,'approval_required');
 for(let i=3;i<6;i++)await photos.saveProfilePhoto(env,'a',form());await assert.rejects(photos.saveProfilePhoto(env,'a',form()),e=>e.status===400);
 const all=db.prepare("SELECT id FROM profile_photos WHERE user_id='a'").all();for(const p of all.slice(1))await photos.removeProfilePhoto(env,'a',p.id);await assert.rejects(photos.removeProfilePhoto(env,'a',all[0].id),e=>e.status===400);assert.equal(db.prepare("SELECT COUNT(*) n FROM profile_photos WHERE user_id='a' AND is_primary=1").get().n,1);
 const oldErrors=console.error;console.error=()=>{};failDelete=true;await photos.saveProfilePhoto(env,'a',form(),all[0].id);failDelete=false;console.error=oldErrors;assert(objects.has(db.prepare('SELECT r2_key FROM profile_photos WHERE id=?').get(all[0].id).r2_key));
 const bad=new FormData();bad.append('photo',new File(['not JPEG'],'bad.jpg',{type:'image/jpeg'}));await assert.rejects(photos.saveProfilePhoto(env,'a',bad),e=>e.status===400);
 console.log('PASS photo ownership, 1–6 completed vs unchanged onboarding minimum, canonical order/primary, privacy inheritance, MIME bytes, immutable replacement and R2/D1 failure cleanup');
 const route=load('src/app/api/v1/profile/route.ts'),prefsRoute=load('src/app/api/v1/preferences/route.ts');const url='http://localhost/api/v1/profile';
 const response=await route.GET(new Request(url));assert.equal(response.status,200);const dto=(await response.json()).data;assert.match(response.headers.get('cache-control'),/no-store/);assert.equal(dto.current.user.id,'a');for(const field of ['r2_key','blurred_r2_key','password','providerToken'])assert(!JSON.stringify(dto).includes(field));
 const photoRoute=load('src/app/api/v1/profile/photos/route.ts');assert.equal((await photoRoute.POST(new Request(url+'/photos',{method:'POST',headers:{'X-TUNU-Client':'native','content-type':'multipart/form-data; boundary=bad'},body:'malformed'}))).status,400);
 const patch=body=>new Request(url,{method:'PATCH',headers:{'content-type':'application/json','X-TUNU-Client':'native'},body});
 assert.equal((await route.PATCH(patch('{bad'))).status,400);assert.equal((await route.PATCH(patch('{"userId":"b","bio":"A long valid profile biography"}'))).status,400);
 assert.equal((await route.PATCH(new Request(url,{method:'PATCH',headers:{Origin:'https://attacker.test','content-type':'application/json'},body:'{"bio":"A long valid profile biography"}'}))).status,403);
 session=null;assert.equal((await route.PATCH(patch('{"bio":"A long valid profile biography"}'))).status,401);session={user:{id:'a',name:'a',email:'a@example.test',emailVerified:true}};
 for(const status of ['suspended','banned','deleted']){db.prepare("UPDATE users SET status=? WHERE id='a'").run(status);await assert.rejects(profile.updateProfile(env,'a',{bio:'A long valid profile biography'}),e=>e.status===403);await assert.rejects(photos.reorderProfilePhotos(env,'a',{photoIds:[all[0].id]}),e=>e.status===403);assert.equal((await prefsRoute.PATCH(patch(JSON.stringify(pref)))).status,403);}
 db.prepare("UPDATE users SET status='active' WHERE id='a'").run();db.prepare("UPDATE profiles SET profile_completed_at=NULL WHERE user_id='a'").run();assert.equal((await route.GET(new Request(url))).status,409);
 console.log('PASS native adapters auth/CSRF/malformed requests/restrictions/completion guard, canonical own-only response and private storage-field omission');db.close();
}
main().catch(e=>{console.error(e);process.exitCode=1;});
