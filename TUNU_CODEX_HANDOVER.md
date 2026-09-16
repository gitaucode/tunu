# TUNU current handover

_Last refreshed: 2026-09-16_

This file replaces the older September 12 handover assumptions. For production domain/PWA debugging, `DOMAIN_SPLIT_STATUS.md` is authoritative and must be read before proposing architecture changes.

## Repository and production basics

- Repository: `gitaucode/tunu`
- Production branch: `main`
- Public brand: TUNU
- Canonical user-facing/PWA origin: `https://jointunu.com`
- Legacy/fallback app domain: `https://app.jointunu.com`
- App Worker: `violet-dating`
- D1: `violet-db`
- R2: `violet-profile-photos`
- Stack: Next.js App Router, React, TypeScript, Better Auth, Cloudflare/OpenNext, D1, R2, Cloudflare Pages

Do not rename production infrastructure merely to match the public brand.

## Production architecture

TUNU is **not** deployed as a simple marketing-domain/app-domain split.

It uses a same-origin hybrid setup on `jointunu.com`:

- Cloudflare Pages serves the public marketing/static surface from committed `dist/` files.
- The existing `violet-dating` Worker serves explicit `jointunu.com` routes for `/app/*`, auth routes, `/api/*` and `/_next/*`.
- `app.jointunu.com` stays attached to the same Worker as a legacy/fallback custom domain.

Therefore:

- `https://jointunu.com/` is normally Pages.
- `https://jointunu.com/app/swipe` is the Worker.
- The PWA is installed from `jointunu.com` and launches `/app/swipe` on the same origin.
- The `jointunu.com` service worker can handle `/app/*` because those requests remain same-origin even though Cloudflare routes them to a different backend.

See `DOMAIN_SPLIT_STATUS.md` for the full route map and source-of-truth order.

## Canonical URL configuration

Production intentionally uses:

```text
APP_URL=https://jointunu.com
MARKETING_URL=https://jointunu.com
BETTER_AUTH_URL=https://jointunu.com
```

Do not change those values to `app.jointunu.com` just because the fallback custom domain exists.

## Deployment rules

Application/Worker deploy:

```bash
npm run deploy:app
```

Keep Worker name `violet-dating`.

Marketing/static Pages deploys from committed `dist/` files on `main` through the Cloudflare Pages Git integration.

Do **not** use `npm run deploy:marketing` for production.

Do **not** make `jointunu.com` a Worker custom domain. Preserve the explicit `jointunu.com/...` Worker routes and the fallback `app.jointunu.com` custom domain.

## PWA rules

Canonical manifest remains same-origin with:

```json
{
  "id": "/",
  "start_url": "/app/swipe",
  "scope": "/",
  "display": "standalone"
}
```

Static PWA files exist in both `public/` and `dist/` for the Worker/source and Pages/static deployment paths. When changing manifest, service worker, offline page or branding assets, keep the relevant copies synchronized.

The 2026-09-16 branding cache fix moved the shell cache to `tunu-shell-v6` and versioned icon/splash references with `?v=2` so installed clients stop reusing old artwork.

Also on 2026-09-16, the redundant React splash in `PwaOnlyGate` was removed. While standalone detection is pending it now renders nothing, allowing the OS/browser manifest-generated PWA splash to be the only launch splash. Do not re-add a second React splash unless there is a deliberate UX reason and it has been tested for double-flash behavior.

Android may still retain launcher metadata for an already installed PWA. When validating an app-icon change, verify the live asset first and then uninstall/reinstall the PWA if necessary.

## Current product direction

TUNU is a mobile-first lesbian dating PWA for adults 18+. Core product behavior includes:

- Better Auth signup/login and onboarding
- profile photos and privacy controls
- swipe/discovery flow
- interests/favourites/matching
- full viewed-profile experience
- messages and notifications
- blocking/reporting/unmatching
- profile/settings management

The viewed-profile experience on `main` uses the immersive photo-first full-screen design rather than the older bottom sheet.

## Database safety

Do not casually replace or recreate:

- D1 database `violet-db`
- D1 database ID `90b41c2e-9b19-43e7-8d8a-046be5ddc89d`
- R2 bucket `violet-profile-photos`

Migration `0010_profile_favorites.sql` has already been applied remotely. Do not rerun or roll it back merely for UI/PWA troubleshooting. The additive `profile_favorites` table should remain even if a UI release is reverted.

## Debugging discipline

Before concluding that the architecture is broken:

1. Inspect `wrangler.jsonc`.
2. Inspect `src/lib/public-urls.ts`.
3. Inspect both manifests and both service workers.
4. Read `DOMAIN_SPLIT_STATUS.md`.
5. Test the exact live URL and determine whether Pages or the Worker owns that path.
6. Distinguish a stale installed-PWA cache from a routing/deployment failure.

Do not use old branch names, old Worker migration plans, or earlier domain-split notes as current production truth.