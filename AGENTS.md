<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# TUNU production architecture — read before debugging deployment/PWA

Before changing domains, PWA install behavior, Worker routes, auth base URLs, manifests or service workers, read `DOMAIN_SPLIT_STATUS.md` and inspect the current `wrangler.jsonc`.

Critical production facts:

- Canonical user-facing/PWA origin: `https://jointunu.com`.
- The architecture is **same-origin hybrid routing**, not a simple two-domain split.
- Cloudflare Pages serves the marketing/static surface from committed `dist/` files.
- Existing Worker `violet-dating` serves explicit `jointunu.com` paths including `/app/*`, auth routes, `/api/*` and `/_next/*`.
- `app.jointunu.com` is a legacy/fallback custom domain on the same Worker, not the canonical PWA origin.
- `APP_URL`, `MARKETING_URL` and `BETTER_AUTH_URL` intentionally use `https://jointunu.com`.
- The PWA is installed from `jointunu.com`; manifest `start_url` is `/app/swipe`, which is valid because `/app/*` on the same origin routes to the Worker.
- Do not create/switch production to a `tunu-app` Worker. Keep Worker `violet-dating`, D1 `violet-db`, and R2 `violet-profile-photos` unless an explicit migration is requested.
- Deploy the app with `npm run deploy:app`.
- Do not run `npm run deploy:marketing`; Pages deploys committed `dist/` from `main`.
- Do not make `jointunu.com` a Worker custom domain; preserve the explicit path routes plus the `app.jointunu.com` fallback custom domain.
- For PWA/static branding changes, keep relevant `public/` and `dist/` assets in sync and account for service-worker/browser launcher caching.

When documentation conflicts, use this priority for production architecture: current `wrangler.jsonc` and live route behavior first, then `src/lib/public-urls.ts`, manifests/service workers, then `DOMAIN_SPLIT_STATUS.md`. Treat older handover/rebrand notes as historical unless explicitly refreshed.