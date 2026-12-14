const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { transformSync } = require('esbuild');

// Loads src/lib/auth.ts with its dependencies stubbed, so the test can count
// how often betterAuth is built and see which request background work joins.
function load() {
  let current = null;
  const built = [];
  const sent = [];
  const module = { exports: {} };
  const code = transformSync(fs.readFileSync('src/lib/auth.ts', 'utf8'), { loader: 'ts', format: 'cjs', target: 'es2022' }).code;
  const deps = {
    'better-auth': { betterAuth: options => { const auth = { options }; built.push(auth); return auth; } },
    'better-auth/api': { APIError: class APIError extends Error {}, createAuthMiddleware: fn => fn },
    '@better-auth/expo': { expo: () => ({ id: 'expo' }) },
    '@opennextjs/cloudflare': { getCloudflareContext: async () => current },
    '@/lib/email': { sendTunuEmail: async message => { sent.push(message); } },
    '@/lib/password-policy': { checkPassword: () => ({ valid: true }), PASSWORD_MAX_LENGTH: 128, PASSWORD_MIN_LENGTH: 8 },
  };
  vm.runInNewContext(code, {
    module, exports: module.exports, console, WeakMap, Promise, Set,
    process: { env: { NODE_ENV: 'production' } },
    require: name => { assert(name in deps, `Unexpected dependency ${name}`); return deps[name]; },
  });
  return {
    getAuth: module.exports.getAuth, built, sent,
    request(env) {
      const waited = [];
      current = { env, ctx: { waitUntil(task) { assert.equal(this, current.ctx, 'waitUntil keeps its receiver'); waited.push(task); } } };
      return waited;
    },
  };
}

const settle = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };

async function main() {
  const h = load();
  const env = { DB: {}, BETTER_AUTH_SECRET: 's', RESEND_API_KEY: 'key', TUNU_EMAIL_FROM: 'TUNU <hello@jointunu.com>' };

  h.request(env);
  const first = await h.getAuth();
  h.request(env);
  const second = await h.getAuth();
  assert.equal(h.built.length, 1, 'betterAuth is built once per Worker environment, not on every request');
  assert.equal(first, second, 'Later requests reuse the same auth instance');

  h.request({ ...env });
  await h.getAuth();
  assert.equal(h.built.length, 2, 'A different environment gets its own instance');

  // Background email joins the request that triggered it, not the first one.
  const firstRequest = h.request(env);
  const auth = await h.getAuth();
  const laterRequest = h.request(env);
  await auth.options.emailVerification.sendVerificationEmail({ user: { email: 'member@example.test' }, url: 'https://jointunu.com/verify' });
  await settle();
  assert.equal(firstRequest.length, 0, 'Email work is never attached to an earlier request');
  assert.equal(laterRequest.length, 1, 'Email work keeps the current request alive until it is sent');
  assert.equal(h.sent.length, 1);
  assert.equal(h.sent[0].to, 'member@example.test');

  console.log('PASS auth instance reused per environment and background email attached to the current request');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
