# TUNU

TUNU is a women-only lesbian dating web app for adults 18+.

**Public brand:** TUNU  
**Canonical domain:** `jointunu.com`

## Product rules currently locked

- Women-only lesbian dating.
- Members must upload at least one real photo.
- Photo privacy modes: public, reveal after mutual match, or approval-only.
- Approval-only access is granted per viewer and can be revoked.
- Private-photo profiles can still discover, show interest, match and chat.
- Exact member coordinates are never intended to be exposed to other users.

## Stack

- Next.js + TypeScript
- Better Auth for sessions and email/password authentication
- Cloudflare Workers through OpenNext
- Cloudflare D1 for auth and relational application data
- Cloudflare R2 for private profile photos and derivatives
- Resend for verification and password-reset email delivery once configured

## Rebrand note

The product was previously developed under the working name Violet. The public product, UI, auth emails and documentation now use TUNU.

Some deployed infrastructure identifiers intentionally still use the old working-name strings, including the repository name, Cloudflare worker name, D1 database name `violet-db`, and R2 bucket name `violet-profile-photos`. Do not rename these just for branding. They are internal resource identifiers and changing them can break deployed bindings or create unnecessary migrations.

## Repository transition

The original static homepage prototype remains under `dist/` as a visual/content reference. It has been rebranded to TUNU, while the live Next.js homepage lives under `src/app`.

## Local setup

```bash
npm install
npm run dev
```

For Cloudflare bindings and D1 work, the currently deployed resources retain their existing infrastructure names:

```bash
npx wrangler d1 create violet-db
npx wrangler r2 bucket create violet-profile-photos
```

Put the real D1 database id into `wrangler.jsonc`, then apply the schema locally only when bindings are configured for local resources:

```bash
npm run db:migrate:local
```

Remote migrations should only be applied after the Cloudflare resources and environment are confirmed:

```bash
npm run db:migrate:remote
```

> Current development bindings point at remote D1 and R2. Running the app locally can therefore modify live data. Do not run the local QA script until bindings have been switched back to local-only resources.

## Authentication email setup

TUNU supports verified-email sign-in and password resets through Better Auth. Email delivery is activated only when both Resend values are configured, so an unconfigured development environment does not lock existing test accounts out.

Resend setup is still pending.

Copy `.dev.vars.example` to `.dev.vars` for local development, then set the corresponding production secrets in Cloudflare when Resend is ready:

```bash
npx wrangler secret put RESEND_API_KEY
npx wrangler secret put TUNU_EMAIL_FROM
```

`TUNU_EMAIL_FROM` must use a sender on a domain verified with Resend, for example `TUNU <auth@jointunu.com>` once `jointunu.com` has been configured for sending.

When email delivery is configured:

- new email/password accounts must verify their email before signing in;
- verification links expire after one hour;
- successful verification signs the member in and continues to onboarding;
- password-reset links expire after one hour;
- resetting a password revokes the member's other sessions.

See `AUTH_STATUS.md` for the remaining Resend setup and QA checklist.

## Current app routes

- `/`
- `/login`
- `/signup`
- `/verify-email`
- `/forgot-password`
- `/reset-password`
- `/onboarding`
- `/app/discover`
- `/app/likes`
- `/app/matches`
- `/app/messages`
- `/app/profile`
- `/app/settings`
