import type { PhotoCacheStatus } from '@/lib/native-photo-cache';
type Stage = 'auth' | 'member' | 'photo' | 'storage';

export function photoTiming(request: Request, kind: 'original' | 'preview') {
  const enabled = request.headers.get('X-TUNU-Photo-Timing') === '1';
  const clock = () => performance.now();
  const start = enabled ? clock() : 0;
  let previous = start;
  const stages: Partial<Record<Stage, number>> = {};
  return {
    mark(stage: Stage) {
      if (!enabled) return;
      const now = clock(); stages[stage] = Math.max(0, Math.round(now - previous)); previous = now;
    },
    ready(headers: Headers, bytes: number, cache?: PhotoCacheStatus) {
      if (!enabled) return;
      // Workers owns Content-Length; this diagnostic field does not alter framing.
      if (Number.isSafeInteger(bytes) && bytes >= 0) headers.set('X-TUNU-Photo-Bytes', String(bytes));
      if (cache) headers.set('X-TUNU-Photo-Cache', cache);
      const readyMs = Math.max(0, Math.round(clock() - start));
      headers.set('Server-Timing', [...Object.entries(stages).map(([name, ms]) => `${name};dur=${ms}`), `ready;dur=${readyMs}`].join(', '));
      console.info(`[TUNU_PHOTO_TIMING] ${JSON.stringify({ kind, ...stages, readyMs, bytes: Number.isSafeInteger(bytes) && bytes >= 0 ? bytes : null, ...(cache ? { cache } : {}) })}`);
    },
  };
}
