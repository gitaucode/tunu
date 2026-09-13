# TUNU domain split

Marketing: https://jointunu.com
App: https://app.jointunu.com

## Working now
- Both custom domains are attached to the current Worker.
- `app.jointunu.com` resolves correctly and sends unauthenticated app traffic to `/login`.
- Better Auth uses the app domain.
- Google OAuth works on the app domain.
- Marketing Log in / Create profile CTAs point directly to `app.jointunu.com`.
- App auth pages send logo / Back to home navigation to `jointunu.com`.
- The marketing-only Worker config has no D1, R2, or app-secret bindings.
- The app Worker config retains D1/R2 and pins the canonical marketing/app/auth URLs.

## Final physical split
The repository is prepared for two deployments:

- `npm run deploy:marketing` -> Worker `tunu-marketing` -> `jointunu.com`
- `npm run deploy:app` -> Worker `tunu-app` -> `app.jointunu.com`

Before moving the live app domain from the temporary `violet-dating` Worker to `tunu-app`, copy the app runtime secrets/variables to the new Worker, including Better Auth, Google, Resend/email, and VAPID values used in production. Verify login, Google OAuth, email verification/reset, D1, R2 photo access, and notifications on `tunu-app` before removing the domains from `violet-dating`.
