# TUNU current handover

## Local photo approval management — 2026-10-04

Native Photos/Privacy -> Photo access manages the existing per-member grant with eligible active matches, canonical Approve and confirmed Revoke, safe previews, refresh/pagination and failure/retry. No pending request/denial operation exists in the web product; none is invented. Shared web/native service uses existing photo_access and live match/account/safety checks. Local Android verifies approve/revoke, viewer and owner force-stop/reopen, and offline revoke/retry; local cross-account routes verify stale access denial, privacy transitions, unmatch/rematch and block. Automated suites/typechecks/lint/Doctor and backend build pass (existing prerender schema warnings remain). See PHOTO_APPROVALS.md for the audit, contracts, evidence, build result and limits. Milestone is included in the local checkpoint; no push/deploy/remote migration, schema/dependency change or notification work. Pre-existing backend changes and local QA artifacts remain outside milestone scope.

## Local Profile, Preferences and Privacy — 2026-10-04

Implemented locally with shared existing web rules and authenticated native routes, section-based profile editing, photo management, preferences and privacy. Automated suites/typechecks/lint/Doctor and backend build pass; Android/local verification passes for edits/persistence, photos/order/main, preferences, cross-account privacy, free/active-Plus gates, hidden-chat retention and offline-save retry; see PROFILE_SETTINGS.md for evidence and limitations. Included in the local checkpoint; no schema/dependency change, push, deploy or remote migration. Backend pre-existing local files remain preserved.

_Last refreshed: 2026-10-04 (local native milestone; historical production notes retained)_

## Local core messaging milestone — 2026-10-04

Core text messaging is implemented locally; see MESSAGING.md and the native repository's MESSAGING.md. Shared messaging.ts powers the existing web page/legacy routes and authenticated native conversation list/history/send/read/resolve/primary-photo routes. Matches create the same canonical conversation as before. Sender identity comes from session; live participant membership, both account restrictions and bidirectional blocks are enforced, including inside conditional writes. Existing report/paused/discovery-hidden chat semantics remain. Plain trimmed 1–2000-character text, stable tuple pagination, canonical UUID retry timestamps, safe DTOs and existing unread markers are implemented. No new schema, dependency, production config, realtime infrastructure or remote operation.

Backend tests/typecheck and one-worker production build pass. Existing Better Auth prerender schema warnings remain. Local HTTP/D1/R2 verify canonical conversation for A/B, actual Android sends, private-photo denial, safe DTOs, older pages, unread clearing and duplicate replay without another row/notification. Native emulator-5554 verifies two-way A/B replies, keyboard-open sending, latest/older scrolling, unread state, offline/retry, force-stop/reopen and profile Block cleanup/stale-route denial. Both accounts are denied history/send/read/photo/resolve after the actual block; 59 historical rows remain and no blocked row is inserted. Native MESSAGING.md records the completed evidence and temporary emulator graphics recovery settings/ANR limitations. Core messaging is included in a local checkpoint; it remains unpushed. The pre-existing dev:android addition, generated next-env.d.ts development imports and untracked scripts/qa-native-connections.mjs are retained. Credentials/helpers/screenshot captures stay outside milestone files.

## Local Interests and Matches milestone — 2026-10-03

Implemented shared connections counts/lists and authenticated native sent/received/matches endpoints; see INTERESTS_MATCHES.md and native HANDOVER.md. Received is count-only for free/expired accounts and member rows require active TUNU+ in the shared service. Existing interest/match/photo/safety services are reused. Relationship profiles now bypass discovery search preferences only after authorized relationship checks; safety, account eligibility and photo privacy remain enforced. Web Matches adopts shared queries, closing its legacy hidden/report/incomplete/seeded list/count gaps consistently with Meet. No messaging, checkout, schema/dependency or production configuration changes.

Backend tests/typecheck/build pass; actual local HTTP/SQL and Android verified pending, free gate, local Plus, reciprocal canonical matches/private photo rules, B reopen and report/block cleanup from Matches. Offline refresh displays error/retry. Relationship dates and bulk page query budget are covered by regression tests. Build passed with a temporary one-worker setting after the initial parallel run hit local database timeouts; prerender schema warnings and emulator startup limitations remain documented follow-ups. This milestone is included in a local checkpoint (Add shared interests and matches APIs); no push/deploy/remote operations. The fixture-dependent local replay helper scripts/qa-native-connections.mjs remains untracked and excluded. Pre-existing dev:android and generated next-env.d.ts remain intact. Only the new connections test addition in package.json belongs to this milestone.

## Local member safety milestone — 2026-10-03

Native viewed-member Block/Report are implemented and verified locally against this repository. See MEMBER_SAFETY.md and native HANDOVER.md for contracts, audit, Android evidence and replay. The existing web safety mutations are shared through safety.ts, with one existing reason list, authenticated versioned endpoints, canonical persisted results and safe native report retries using the existing report primary key. No schema/migration, dependency or production configuration change. The existing suspended/banned/deleted restriction policy now also covers the web safety route, which previously omitted that check.

Backend tests/typecheck/build and native tests/typecheck/lint/Doctor (21/21) pass. Emulator-5554 verified Block confirmation/cancellation/removal/unavailable route and Report reason/details/connection failure/retry/submission confirmation/removal. Actual local HTTP/SQL verified reverse block exclusion, preserved interest, one open report after retry and reporter-only exclusion. Screenshots/credentials/helpers stay outside repository commits. The two pre-existing local dev:android/next-env.d.ts changes are preserved; the package test addition is new safety work. This safety milestone is included in a local checkpoint and has not been pushed/deployed. No remote operations. At the safety checkpoint Interests/Matches had not started; the subsequent milestone is recorded above. iOS/physical devices and broad accessibility remain unverified.

The following Meet entry records the preceding checkpoint; its recommended safety follow-up is now completed above.

## Local native Meet milestone — 2026-10-02

The native Meet feed, viewed-member profile and interest action are implemented locally against this exact repository and `D:\01_Projects\Mobile Apps\tunu-mobile`. This work is not deployed. Production architecture/configuration and schema are unchanged; no remote D1/R2 operations were performed.

- `src/lib/services/discovery.ts` extracts the current web candidate eligibility, preferences, categories and ranking. `/app/swipe` calls it; native excludes seeded beta profiles. Self/incomplete/hidden/inactive/reported/blocked/incognito rules, age/distance and active-only TUNU+ filters are retained. Member ID breaks ranking ties for pagination. Distance still requires coordinates on both profiles.
- `discovery-action.ts` extracts existing interest/pass/introduction/match side effects for web/native reuse. Duplicate interest returns canonical success before quota; reciprocal likes can repair a missing match. Reported/disabled seeded targets are rejected consistently with discovery. Native adds no messaging or push implementation.
- `photo-access.ts` extracts original-photo access and its query. Public/match/approval rules and the existing web blurred-image behavior are preserved.
- Added authenticated `GET /api/v1/meet`, `GET /api/v1/members/:id`, `POST /api/v1/members/:id/interest` (`{}` only), and `GET /api/v1/members/:id/photos/:photoId`. Explicit viewer-safe DTOs exclude email/DOB/coordinates/private answers/moderation/storage keys. Locked photos have null URLs; the binary endpoint rechecks current target eligibility and photo access with no-store headers.
- The feed paginates the existing bounded 120-candidate pool. Cursors are viewer-bound, validated and return an actionable refresh error when their anchor disappears. Ranking changes between requests are not a frozen snapshot; native deduplicates pages. Direct member lookup applies the same filters to the target without dropping it solely because it falls outside the feed cap, including reopening an outgoing interest.
- `npm test` includes real-SQL Meet regression coverage. `npm run test:meet:local` exercises actual localhost auth/onboarding/photo/discovery/interest APIs against local D1/R2, including bidirectional blocks, inactive statuses, duplicates, reciprocal matching and match/approval/revocation photo access. It refuses nonlocal hosts/remote bindings. Optional `TUNU_QA_KEEP=1` writes retained disposable account credentials only to the OS temp directory.

Backend tests/typecheck/build and native tests/typecheck/lint/Expo Doctor (21/21) passed. Android evidence, full audit, limitations and next scope are documented in native `MEET_DISCOVERY.md` and `HANDOVER.md`. Existing local `dev:android` package script and generated `next-env.d.ts` changes predated this milestone and remain local. Do not include ignored environment/state, device screenshots or temporary credential files in a future checkpoint.

Next recommended milestone is native block/report controls, followed by Interests/Matches navigation. Neither has started. iOS/physical-device QA, native discovery preference editing, lists and photo-approval controls remain follow-ups. The historical production handover below remains unchanged.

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
