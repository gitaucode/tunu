import { getCloudflareContext } from '@opennextjs/cloudflare';
import type { CloudflareEnv } from '@/lib/cloudflare';

export type PhotoCacheStatus = 'hit' | 'miss' | 'bypass';
const CACHE_NAME = 'tunu-authorized-photo-bytes-v1';
const TTL_MS = 5 * 60 * 1000;
const MAX_BYTES = 1024 * 1024;
const METADATA = ['content-type', 'content-language', 'content-disposition', 'content-encoding', 'expires'];

// Call only after live session, member and photo authorization. This named
// Cache API store is internal; it never caches an HTTP endpoint or permission.
// Upload/replacement keys are immutable UUIDs, so a replacement gets a new key.
export async function getNativePhotoObject(env: CloudflareEnv, objectKey: string, variant: 'public' | 'preview' | 'private') {
  let cache: Cache | undefined;
  let key: Request | undefined;
  let schedule: ((task: Promise<unknown>) => void) | undefined;
  if (variant !== 'private' && typeof caches !== 'undefined') {
    try {
      const runtime = await getCloudflareContext({ async: true });
      if (runtime.ctx?.waitUntil) {
        schedule = task => runtime.ctx.waitUntil(task);
        cache = await caches.open(CACHE_NAME);
        const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${variant}:${objectKey}`));
        const hash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
        key = new Request(`https://jointunu.com/__internal-photo-bytes/v1/${hash}`);
        const cached = await cache.match(key);
        if (cached) {
          const size = Number(cached.headers.get('X-TUNU-Object-Size'));
          const expires = Number(cached.headers.get('X-TUNU-Object-Expires'));
          if (cached.status === 200 && cached.body && Number.isSafeInteger(size) && size > 0 && size <= MAX_BYTES && Number.isSafeInteger(expires) && expires > Date.now()) {
            return { body: cached.body, size, cacheStatus: 'hit' as PhotoCacheStatus,
              writeHttpMetadata(headers: Headers) { for (const name of METADATA) { const value = cached.headers.get(name); if (value !== null) headers.set(name, value); } } };
          }
          void cached.body?.cancel().catch(() => {});
        }
      }
    } catch { cache = undefined; key = undefined; schedule = undefined; }
  }
  const object = await env.PROFILE_PHOTOS.get(objectKey);
  if (!object) return null;
  let body = object.body;
  let cacheStatus: PhotoCacheStatus = 'bypass';
  if (cache && key && schedule && Number.isSafeInteger(object.size) && object.size > 0 && object.size <= MAX_BYTES) {
    const headers = new Headers();
    object.writeHttpMetadata(headers);
    headers.set('Cache-Control', `public, max-age=${TTL_MS / 1000}`);
    headers.set('X-TUNU-Object-Size', String(object.size));
    headers.set('X-TUNU-Object-Expires', String(Date.now() + TTL_MS));
    const [clientBody, cacheBody] = body.tee();
    body = clientBody;
    // Stream to the caller immediately; cache population is background work.
    const write = Promise.resolve().then(() => cache!.put(key!, new Response(cacheBody, { headers }))).catch(() => {});
    try { schedule(write); } catch { /* Cache work must never break photo delivery. */ }
    cacheStatus = 'miss';
  }
  return { body, size: object.size, cacheStatus, writeHttpMetadata: (headers: Headers) => object.writeHttpMetadata(headers) };
}
