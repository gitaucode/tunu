# TUNU

TUNU is a women-only lesbian dating web app for adults 18+.

**Public brand:** TUNU  
**Repository:** `gitaucode/tunu`  
**Canonical domain and PWA origin:** `jointunu.com`  
**Legacy/fallback app domain:** `app.jointunu.com`

## Production architecture

TUNU uses a same-origin hybrid Cloudflare setup on `jointunu.com`:

- Cloudflare Pages serves the public marketing/static surface from committed `dist/` files.
- Existing Worker `violet-dating` serves explicit `jointunu.com` path routes for `/app/*`, auth, `/api/*` and `/_next/*`.
- `app.jointunu.com` remains attached to the same Worker as a legacy/fallback custom domain.
- The PWA is installed from `jointunu.com`; its `/app/swipe` start URL stays on the same origin and is routed to the Worker.

Do not infer that `jointunu.com` is Pages-only. See `DOMAIN_SPLIT_STATUS.md` for the authoritative routing/deployment map before changing domain, PWA, Worker or auth URL configuration.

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
- Cloudflare Pages for the static marketing surface
- Cloudflare D1 for auth and relational application data
- Cloudflare R2 for private profile photos and derivatives
- Resend for verification and password-reset email delivery

## Rebrand note

The product was previously developed under the working name Violet. The public product, repository, UI, auth emails and documentation now use TUNU.

Some deployed infrastructure identifiers intentionally still use old working-name strings:

- production Worker: `violet-dating`
- D1 database: `violet-db`
- R2 bucket: `violet-profile-photos`

Do not rename or replace those production resources just for branding. They are operational identifiers and changing them can break deployed bindings or create unnecessary migrations.

Do not create/switch production to a `tunu-app` Worker or a `tunu-marketing` Worker unless there is an explicit migration plan. The supported deployment model is the existing `violet-dating` Worker plus Cloudflare Pages from `dist/`.

## Repository/deployment model

`dist/` is the live static Cloudflare Pages output for the marketing surface. Changes that must be visible from Pages need to be committed there when no build step regenerates them.

The authenticated Next.js application is deployed through the existing Worker and reached canonically through `jointunu.com/app/*` path routing.

App deployment:

```bash
npm run deploy:app
```

Do not use `npm run deploy:marketing` for production. The Pages project deploys `dist/` from `main` via Git integration.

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

TUNU supports verified-email sign-in and password resets through Better Auth. Production email delivery uses Resend through the configured `RESEND_API_KEY` and `TUNU_EMAIL_FROM` values.

Copy `.dev.vars.example` to `.dev.vars` for local development, then set the corresponding production secrets in Cloudflare:

```bash
npx wrangler secret put RESEND_API_KEY
npx wrangler secret put TUNU_EMAIL_FROM
```

`TUNU_EMAIL_FROM` must use a sender on a domain verified with Resend.

When email delivery is configured:

- new email/password accounts must verify their email before signing in;
- verification links expire after one hour;
- successful verification signs the member in and continues to onboarding;
- password-reset links expire after one hour;
- resetting a password revokes the member's other sessions.

See `AUTH_STATUS.md` for the authentication QA checklist.

## Current app routes

Canonical production app routes are under `jointunu.com`, with Worker routing for app/auth/API paths. Examples include:

- `/login`
- `/signup`
- `/verify-email`
- `/forgot-password`
- `/reset-password`
- `/onboarding`
- `/app/swipe`
- `/app/discover`
- `/app/likes`
- `/app/matches`
- `/app/messages`
- `/app/profile`
- `/app/settings`

For route ownership and PWA behavior, use `wrangler.jsonc` and `DOMAIN_SPLIT_STATUS.md` as the current sources of truth.