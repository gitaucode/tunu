# Violet

Violet is a women-only lesbian dating web app for adults 18+.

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
- Resend for verification and password-reset email delivery

## Repository transition

The original static homepage prototype remains under `dist/` as the visual/content reference while it is migrated into the Next.js application. Do not delete it until the marketing homepage has been recreated and reviewed.

## Local setup

```bash
npm install
npm run dev
```

For Cloudflare bindings and D1 work:

```bash
npx wrangler d1 create violet-db
npx wrangler r2 bucket create violet-profile-photos
```

Put the real D1 database id into `wrangler.jsonc`, then apply the schema locally:

```bash
npm run db:migrate:local
```

Remote migrations should only be applied after the Cloudflare resources and environment are confirmed:

```bash
npm run db:migrate:remote
```

## Authentication email setup

Violet supports verified-email sign-in and password resets through Better Auth. Email delivery is activated only when both Resend values are configured, so an unconfigured development environment does not lock existing test accounts out.

Copy `.dev.vars.example` to `.dev.vars` for local development, then set the corresponding production secrets in Cloudflare:

```bash
npx wrangler secret put RESEND_API_KEY
npx wrangler secret put VIOLET_EMAIL_FROM
```

`VIOLET_EMAIL_FROM` must use a sender on a domain verified with Resend, for example `Violet <auth@example.com>`.

When email delivery is configured:

- new email/password accounts must verify their email before signing in;
- verification links expire after one hour;
- successful verification signs the member in and continues to onboarding;
- password-reset links expire after one hour;
- resetting a password revokes the member's other sessions.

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
