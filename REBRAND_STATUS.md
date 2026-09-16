# TUNU rebrand status

_Last refreshed: 2026-09-16_

## Canonical identity

- Product name: **TUNU**
- Wordmark: `tunu`
- Canonical URL/PWA origin: `https://jointunu.com`
- Legacy/fallback app domain: `https://app.jointunu.com`
- Previous public working name: Violet, retired

## Production architecture note

The current deployment is a same-origin hybrid on `jointunu.com`, not a simple marketing/app domain split.

- Cloudflare Pages serves the marketing/static surface from committed `dist/` files.
- Existing Worker `violet-dating` serves explicit `jointunu.com` app/auth/API/Next.js routes.
- `app.jointunu.com` remains a fallback custom domain on the same Worker.

For current routing, PWA and deployment rules, read `DOMAIN_SPLIT_STATUS.md`. Do not use old branch/deployment notes as architecture truth.

## Public rebrand completed

Public-facing branding now uses TUNU across the main product surfaces, including:

- marketing content and metadata
- auth UI and transactional-email copy
- onboarding and authenticated app shell
- Discover, Interests, Matches, Messages, Profile and Settings
- safety/reporting copy
- PWA manifest/install branding
- app icons and native PWA launch branding
- offline fallback branding

The 2026-09-16 icon refresh uses the new coral infinity mark for app/PWA icons. The redundant React splash rendered by `PwaOnlyGate` was removed on 2026-09-16 so launch does not show two logos in succession. The visible startup splash is now the OS/browser PWA splash generated from the manifest icon and white background. The full TUNU wordmark splash asset remains available for offline/static branding where referenced.

## Intentionally retained internal identifiers

These are operational identifiers, not public branding, and should remain unless there is an explicit migration plan:

- production Worker: `violet-dating`
- D1 database: `violet-db`
- D1 database ID: `90b41c2e-9b19-43e7-8d8a-046be5ddc89d`
- R2 bucket: `violet-profile-photos`
- existing database table/record identifiers
- internal legacy names where renaming has no user-facing benefit

Do not create replacement infrastructure solely to remove the old Violet name.

## PWA branding state

The canonical PWA is installed from `jointunu.com`.

Current cache-busting/startup state:

- shell cache: `tunu-shell-v6`
- icon/splash asset references: versioned with `?v=2` where used
- manifest background/theme: white (`#ffffff`)
- native OS/browser launch splash: manifest-driven, white background
- `PwaOnlyGate`: no second React splash while standalone detection is pending

Relevant static files are maintained in both `public/` and `dist/` where required by the Worker/source and Pages deployment paths.

When testing launcher-icon changes on Android, verify the live asset URL first. An existing installed PWA may still need to be uninstalled and reinstalled because launcher metadata can remain cached outside the service-worker asset cache.

## Source-of-truth warning for future debugging

If another debugger or coding agent reports that `jointunu.com/app/*` must 404 because the root site is Pages, that reasoning is incomplete. `wrangler.jsonc` explicitly routes those paths to the Worker.

If an agent suggests changing `APP_URL` or `BETTER_AUTH_URL` to `app.jointunu.com`, verify current architecture first. Production intentionally uses `jointunu.com` as the canonical app/PWA/auth origin.

Use this order:

1. current `wrangler.jsonc`
2. current `src/lib/public-urls.ts`
3. current manifests/service workers
4. `DOMAIN_SPLIT_STATUS.md`
5. live HTTP behavior

Historical documentation must not override those sources.