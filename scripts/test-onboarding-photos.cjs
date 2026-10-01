const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { transformSync } = require('esbuild'); // Already provided by the Wrangler toolchain.
function load(path, deps = {}) {
  const module = { exports: {} };
  const source = transformSync(fs.readFileSync(path, 'utf8'), { loader: 'ts', format: 'cjs', target: 'es2022' }).code;
  vm.runInNewContext(source, { module, exports: module.exports, require: (name) => deps[name], File, crypto, Date, Set, Uint8Array,
    console: { error() {} } });
  return module.exports;
}
const image = load('src/lib/image-upload.ts');
const { saveOnboardingPhotos } = load('src/lib/services/onboarding-photos.ts', { '@/lib/image-upload': image });
function environment({ oldCleanupFails = false, putFails = false, batchFails = false } = {}) {
  const objects = new Set(['old.jpg', 'old-private.svg']);
  let committed = false;
  return { objects, get committed() { return committed; },
    DB: { prepare() { return { bind() { return this; }, async first() { return { user_id: 'qa', profile_completed_at: null }; },
      async all() { return { results: [{ r2_key: 'old.jpg', blurred_r2_key: 'old-private.svg' }] }; } }; },
      async batch() { if (batchFails) throw new Error('D1 failure'); committed = true; } },
    PROFILE_PHOTOS: { async put(key) {
      if (putFails && key.endsWith('.webp')) throw new Error('R2 failure');
      // Ensure rollback waits for the companion write, even when one write fails immediately.
      await new Promise((resolve) => setTimeout(resolve, 10)); objects.add(key);
    }, async delete(key) { if (oldCleanupFails && key.startsWith('old')) throw new Error('Cleanup failure'); objects.delete(key); } },
  };
}
async function main() {
  const file = new File([fs.readFileSync('public/marketing/step-profile.webp')], 'fixture.webp', { type: 'image/webp' });
  const input = { photos: [file, file], privatePreviews: [], visibility: 'approval_required' };
  const cleanupFailure = environment({ oldCleanupFails: true });
  assert.equal((await saveOnboardingPhotos(cleanupFailure, 'qa', input)).ok, true);
  assert.equal(cleanupFailure.committed, true); assert.equal(cleanupFailure.objects.size, 6);
  const storageFailure = environment({ putFails: true });
  assert.equal((await saveOnboardingPhotos(storageFailure, 'qa', input)).ok, false);
  assert.equal(storageFailure.committed, false); assert.deepEqual([...storageFailure.objects], ['old.jpg', 'old-private.svg']);
  const databaseFailure = environment({ batchFails: true });
  assert.equal((await saveOnboardingPhotos(databaseFailure, 'qa', input)).ok, false);
  assert.deepEqual([...databaseFailure.objects], ['old.jpg', 'old-private.svg']);
  console.log('PASS committed photos survive old cleanup failure; failed uploads and D1 commits roll back new objects');
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
