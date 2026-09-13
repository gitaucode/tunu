# TUNU domain split

Marketing: https://jointunu.com
App: https://app.jointunu.com

## Chosen production architecture

Keep the existing `violet-dating` Cloudflare Worker as the application Worker. It already has the production Better Auth, Google OAuth, D1, R2, Resend and notification configuration.

- `app.jointunu.com` -> existing `violet-dating` Worker
- `jointunu.com` -> static Cloudflare Pages site from `dist/`

This avoids recreating or copying the application's production secrets and bindings into a new Worker.

## Static marketing site

The `dist/` directory is the standalone marketing site. Its login and signup CTAs point to `https://app.jointunu.com`.

For Cloudflare Pages:

- Repository: `gitaucode/tunu`
- Production branch: `main`
- Build command: leave blank
- Build output directory: `dist`

Attach `jointunu.com` to the Pages project only after its preview deployment is verified.

## App Worker

The active `wrangler.jsonc` intentionally keeps the existing internal Worker name `violet-dating` and now declares only `app.jointunu.com` as its custom domain. D1 `violet-db` and R2 `violet-profile-photos` remain unchanged.

Do not migrate the app to the experimental `tunu-app` Worker. It can be deleted after the static marketing site is live and the existing app Worker has been verified on `app.jointunu.com`.

## Cutover order

1. Deploy `dist/` as a Cloudflare Pages preview.
2. Verify the marketing homepage and every app CTA.
3. Remove `jointunu.com` from the existing `violet-dating` Worker in Cloudflare.
4. Add `jointunu.com` as the custom domain for the Pages project.
5. Verify `jointunu.com` and `app.jointunu.com` independently.
6. Leave the existing application secrets, D1, R2 and OAuth configuration untouched.
