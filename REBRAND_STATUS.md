# TUNU Rebrand Status

_Last updated: 2026-09-12_

## Canonical identity

- **Product name:** TUNU
- **Wordmark:** `tunu`
- **Domain:** `jointunu.com`
- **Canonical URL:** `https://jointunu.com`
- **Previous working name:** Violet, retired for public use

## Completed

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

## Intentionally retained internal identifiers

The following are **not public branding** and are deliberately unchanged for now:

- GitHub repository: `gitaucode/violet-dating`
- npm package name: `violet-dating`
- Cloudflare worker/project name: `violet-dating`
- D1 database name: `violet-db`
- R2 bucket name: `violet-profile-photos`
- existing database table names and IDs
- existing route paths such as `/app/likes`
- internal CSS color-token names where changing them provides no product benefit

These identifiers should only be migrated if there is an operational reason and a deliberate migration plan. Renaming them purely for branding risks breaking deployed bindings.

## Pending external setup

- [ ] Point/configure `jointunu.com` for the production deployment.
- [ ] Create/configure the TUNU Resend account.
- [ ] Verify the sending domain in Resend.
- [ ] Set `RESEND_API_KEY` in Cloudflare.
- [ ] Set `TUNU_EMAIL_FROM` in Cloudflare.
- [ ] Run production/preview auth-email QA.
- [ ] Run a clean production build and visual smoke test after pulling the rebrand.

## No database migration

The TUNU rebrand changes public naming and configuration keys only. No D1 schema migration is required.
