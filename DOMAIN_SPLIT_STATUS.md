# TUNU production architecture

_Last verified: 2026-09-16_

> This file is the canonical architecture note for production domain, PWA, Pages and Worker routing. The filename is historical; production is **not** a simple split where `jointunu.com` is Pages-only and `app.jointunu.com` is the only app host.

## Canonical user-facing origin

The canonical production origin is:

- `https://jointunu.com`

TUNU intentionally uses a **same-origin hybrid** architecture:

- Cloudflare Pages serves the public marketing/static surface from `dist/`.
- The existing Cloudflare Worker `violet-dating` serves application, auth, API and Next.js asset paths on `jointunu.com` through explicit Worker routes.
- `app.jointunu.com` remains attached to the same Worker as a legacy/fallback custom domain. It is **not** the canonical PWA install origin and must not replace `jointunu.com` as `APP_URL` without a deliberate migration.

## Request routing

### Cloudflare Pages on `jointunu.com`

Pages owns the normal static marketing surface, including the root and static PWA files that are present in `dist/`, for example:

- `/`
- `/manifest.json`
- `/sw.js`
- `/offline.html`
- `/pwa/*`
- marketing assets under `/assets/*`

Pages configuration:

- repository: `gitaucode/tunu`
- production branch: `main`
- build command: blank
- output directory: `dist`

### Existing Worker `violet-dating`

`wrangler.jsonc` is the operational source of truth for Worker routing. The Worker must continue to serve these `jointunu.com` path families:

- `/app`
- `/app/*`
- `/login*`
- `/signup*`
- `/forgot-password*`
- `/reset-password*`
- `/verify-email*`
- `/onboarding*`
- `/account-restricted*`
- `/api/*`
- `/_next/*`

The same Worker also keeps the custom domain:

- `app.jointunu.com`

This means `https://jointunu.com/app/swipe` is a Worker request even though `https://jointunu.com/` is a Pages request.

## PWA model

The PWA is intentionally installed from `https://jointunu.com`.

Canonical manifest behavior:

```json
{
  "id": "/",
  "start_url": "/app/swipe",
  "scope": "/",
  "display": "standalone"
}
```

This is valid because the installed PWA, manifest, service worker and app launch URL all use the same origin: `jointunu.com`. The `/app/*` path is then routed by Cloudflare to `violet-dating`.

Do **not** conclude that `/app/swipe` will 404 merely because the root site is static Pages. Cloudflare route matching sends `/app/*` to the Worker before Pages handles the request.

The service worker is also same-origin on `jointunu.com`, so it can handle navigations to `/app/*` and notification targets such as `/app/notifications`.

### Launch splash behavior

The launch splash is intentionally the OS/browser PWA splash generated from the manifest icon plus `background_color`.

`PwaOnlyGate` no longer renders a second React splash while standalone detection is pending; it returns `null` instead. This avoids the previous double-logo flash. Do not diagnose the absence of a React splash as a missing asset or re-add one automatically.

## Canonical environment URLs

These values are intentional in production:

```text
APP_URL=https://jointunu.com
MARKETING_URL=https://jointunu.com
BETTER_AUTH_URL=https://jointunu.com
```

`src/lib/public-urls.ts` should likewise treat `https://jointunu.com` as canonical. `https://app.jointunu.com` is the legacy/fallback app URL.

Do **not** change `APP_URL` or `BETTER_AUTH_URL` to `https://app.jointunu.com` just because that custom domain exists.

## Deployment rules

### App / Worker

Use:

```bash
npm run deploy:app
```

Production Worker name must remain:

```text
violet-dating
```

Do not create or switch production to `tunu-app` merely for branding.

### Marketing / Pages

The marketing site deploys from committed `dist/` files through the Cloudflare Pages Git integration on `main`.

Do **not** run:

```bash
npm run deploy:marketing
```

Do not make `jointunu.com` a Worker custom domain. The Worker should own only the explicit `jointunu.com/...` route patterns plus the legacy `app.jointunu.com` custom domain.

## PWA asset rules

There are two copies of static PWA assets for different deployment paths:

- source/app assets under `public/`
- Pages output under `dist/`

When changing manifest, service-worker, offline-page or PWA branding assets, keep the relevant `public/` and `dist/` copies synchronized.

For installed-client cache changes:

- bump the service-worker shell cache name when needed;
- version changed icon/splash URLs when browser or launcher caching is likely;
- verify the live asset URL, not only the repository file;
- Android may still require uninstall/reinstall before launcher icon metadata changes become visible.

## Infrastructure that must not be casually renamed

Keep these deployed identifiers unless there is an explicit migration plan:

- Worker: `violet-dating`
- D1 database: `violet-db`
- D1 database ID: `90b41c2e-9b19-43e7-8d8a-046be5ddc89d`
- R2 bucket: `violet-profile-photos`

The public brand is TUNU; internal legacy infrastructure names are intentional.

## Debugging source-of-truth order

Before proposing an architecture change, inspect current production configuration in this order:

1. `wrangler.jsonc` for Worker routes, domains, bindings and production URLs.
2. `src/lib/public-urls.ts` for canonical URL intent.
3. `public/manifest.json` and `dist/manifest.json` for PWA origin/start/scope.
4. `public/sw.js` and `dist/sw.js` for service-worker behavior.
5. This file for the intended production architecture.
6. Live HTTP behavior on `jointunu.com` for the exact path being debugged.

Historical handover/rebrand documents can describe earlier deployment plans. They must not override current configuration or this file.

## Quick architecture sanity checks

Before diagnosing a PWA/domain failure, verify all of these instead of assuming a domain split:

```text
https://jointunu.com/                 -> Pages marketing
https://jointunu.com/manifest.json    -> Pages manifest
https://jointunu.com/pwa/...          -> Pages static PWA assets
https://jointunu.com/app/swipe        -> violet-dating Worker
https://jointunu.com/api/...          -> violet-dating Worker
https://jointunu.com/_next/...        -> violet-dating Worker
https://app.jointunu.com              -> legacy/fallback violet-dating Worker custom domain
```

If the live behavior differs from this map, investigate Cloudflare routing/deployment state first. Do not redesign the domain architecture from an old document.