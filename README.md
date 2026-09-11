# Violet

Violet is a women-only lesbian dating web app for adults 18+.

## Product rules currently locked

- Women-only lesbian dating.
- Members must upload at least one real photo.
- Photo privacy modes: public, reveal after mutual match, or approval-only.
- Approval-only access is granted per viewer and can be revoked.
- Private-photo profiles can still discover, like, match and chat.
- Exact member coordinates are never intended to be exposed to other users.

## Stack

- Next.js + TypeScript
- Cloudflare Workers through OpenNext
- Cloudflare D1 for relational application data
- Cloudflare R2 for private profile photos and derivatives
- Cloudflare Durable Objects + WebSockets for live chat coordination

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

## Current app routes

- `/` foundation placeholder while the original homepage is migrated
- `/app/discover` initial logged-in discovery concept
- `/app/likes`
- `/app/matches`
- `/app/messages`
- `/app/profile`

Authentication, onboarding, real discovery queries, matching actions and message persistence are the next implementation stages.
