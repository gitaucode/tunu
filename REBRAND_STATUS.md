# TUNU Rebrand Status

_Last updated: 2026-09-12_

## Canonical identity

- **Product name:** TUNU
- **Wordmark:** `tunu`
- **Domain:** `jointunu.com`
- **Canonical URL:** `https://jointunu.com`
- **Previous working name:** Violet, retired for public use

## Branch status

- **Production branch:** `main`
- **Current working branch:** `astra-review-wip`
- **UI rollback branch:** `astra-review-wip-pre-reference-ui`

The current reference-based authenticated-app redesign is isolated on `astra-review-wip` and must **not** be merged into `main` until the mobile visual review and functional smoke test are complete.

The rollback branch preserves the exact pre-reference-redesign state.

## Completed rebrand work

- [x] Public Next.js homepage rebranded to TUNU.
- [x] Site metadata rebranded to TUNU and pointed at `jointunu.com`.
- [x] Login, signup, email verification, forgot-password and reset-password UI rebranded.
- [x] Better Auth application name and auth-email copy rebranded.
- [x] Transactional email template rebranded.
- [x] Email sender environment variable renamed to `TUNU_EMAIL_FROM`.
- [x] Onboarding copy and validation rebranded.
- [x] App shell, account navigation and mobile navigation rebranded.
- [x] Discover introduction copy rebranded.
- [x] Interests, Matches, member profile, Messages, Profile and Settings copy rebranded.
- [x] Safety/reporting copy rebranded.
- [x] Match celebration accessibility IDs and fallback initial rebranded.
- [x] Marketing favicon and spark asset rebranded.
- [x] Legacy `dist/` marketing prototype rebranded.
- [x] README and auth-status documentation rebranded.
- [x] Current handover moved to `TUNU_CODEX_HANDOVER.md`.
- [x] Local QA fixture copy rebranded.
- [x] `jointunu.com` attached to the Cloudflare Worker and serving the application.
- [x] `www.jointunu.com` configured to redirect to the root domain.

## Current authenticated-app UI redesign

The app UI is being redesigned from the supplied five-screen mobile reference rather than from the earlier tactile-card experiment.

Implemented on `astra-review-wip`:

- [x] Discover changed to an immersive photo-led mobile profile card.
- [x] Discover actions changed to circular Pass / Intro / Interested controls.
- [x] Discover filters moved into a compact app-bar control with mobile sheet behavior.
- [x] Interests redesigned around compact rows and segmented incoming/outgoing tabs.
- [x] Matches redesigned with a recent-match avatar strip and compact match list.
- [x] Messages redesigned with search, All/Unread filters, compact rows and unread badges.
- [x] Profile redesigned with a profile-completion hero, denser photo grid and section tabs.
- [x] Mobile navigation changed from floating-card treatment to an attached app-style bottom bar.
- [x] Discover match celebration now receives the real viewer and target primary-photo IDs.
- [x] Native browser confirmation removed from profile-photo deletion and replaced with in-app confirmation UI.

The redesign changes UI and interaction only. It does not require a database migration.

## Intentionally retained internal identifiers

The following are **not public branding** and are deliberately unchanged for now:

- GitHub repository: `gitaucode/violet-dating`
- npm package name: `violet-dating`
- Cloudflare Worker/project name: `violet-dating`
- D1 database name: `violet-db`
- R2 bucket name: `violet-profile-photos`
- existing database table names and IDs
- existing route paths such as `/app/likes`
- internal CSS color-token names where changing them provides no product benefit

These identifiers should only be migrated if there is an operational reason and a deliberate migration plan. Renaming them purely for branding risks breaking deployed bindings.

## Pending external setup

- [ ] Create/configure the TUNU Resend account.
- [ ] Verify the sending domain in Resend.
- [ ] Set `RESEND_API_KEY` in Cloudflare.
- [ ] Set `TUNU_EMAIL_FROM` in Cloudflare.
- [ ] Run production/preview auth-email QA.
- [ ] Confirm the Worker Git deployment path is stable before removing the older Pages project.

## Pending redesign QA

- [ ] Review Discover against the supplied reference on a real phone.
- [ ] Review Interests against the supplied reference on a real phone.
- [ ] Review Matches against the supplied reference on a real phone.
- [ ] Review Messages against the supplied reference on a real phone.
- [ ] Review Profile against the supplied reference on a real phone.
- [ ] Repeat a clean production build before merge.
- [ ] Run the two-account dating-flow smoke test.
- [ ] Verify mobile messaging with the keyboard open.
- [ ] Verify long names, missing photos, maximum photos and empty states do not break the redesigned layouts.

The user reported completing a local `npm run build` after pulling the redesign, but GitHub currently has no CI status check attached to the redesign branch. Treat the redesign as review-ready, not merge-ready.

## No database migration

The TUNU rebrand and current reference-based UI redesign do not require a new D1 schema migration.
