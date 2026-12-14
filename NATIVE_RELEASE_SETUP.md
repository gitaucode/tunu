# Native Android release integration — 26 October 2026

Companion app: `D:\01_Projects\Mobile Apps\tunu-mobile`. Its `RELEASE_READINESS.md` contains the complete Console setup and device acceptance checks.

New routes:

- `GET /api/v1/billing/google-play`: authenticated store configuration and stable obfuscated account registration.
- `POST /api/v1/billing/google-play`: authenticated Google verification of a purchase token. No client-provided user, price or entitlement is accepted.
- `POST /api/webhooks/google-play`: Google OIDC-authenticated Pub/Sub RTDN; queries Google for canonical state, including deferred purchases associated with registered accounts.
- `POST /api/v1/push`, `DELETE /api/v1/push`: authenticated session-bound device registration/revocation.

Apply **0023_native_store_and_push.sql before deploying**; central Plus reads now combine existing web/referral entitlements with separate Google Play expiry. Existing Paystack entitlements and checkout remain unchanged on the website. Native Android has no website checkout links. No production migration, secrets, deployment or store submission was performed by the code changes.

The migration also creates the read-only `tunu_plus_access` view used by discovery, Incognito visibility checks, connection badges and admin membership reads. Writable web/referral grants and Google purchase records remain independent, so a store refund cannot remove a referral or manual grant. Manage Google refunds/revocations in Play Console; existing manual-grant administration is not a Google refund interface.

Worker configuration:

- `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON`: secret JSON credential with app-scoped Play subscription access.
- `GOOGLE_PLAY_PUBSUB_EMAIL`: OIDC signing service-account email used by the authenticated Pub/Sub push subscription.
- `GOOGLE_PLAY_BILLING_ENABLED=true`: enable new native purchases only after the active product `tunu_plus`, auto-renewing base plan `monthly`, service permissions and RTDN are tested.
- `EXPO_ACCESS_TOKEN`: optional secret, required when Expo enhanced push security is enabled.

RTDN endpoint/audience: `https://jointunu.com/api/webhooks/google-play`. Preserve existing Worker `violet-dating`, D1 `violet-db`, routes, domains and R2. Use **npm run deploy:app**. Publish policy/support changes in committed `dist/` through the existing Pages `main` workflow; never run `deploy:marketing` for this work.

Verification: `npm run lint`, `npm test`, and the Next production build. `scripts/test-google-play.cjs` uses disposable migrated SQLite, mocked Google responses and no real credentials or purchases. It verifies ownership, strict inputs, exact expiry, pending/hold/grace/refund states, deferred RTDN reconciliation, cancellation, deletion isolation and session-safe generic push. Account deletion's existing tests still cover cancellation failures/retry and storage/SQL cleanup.

The public policy/support copy now includes native purchase verification, push and diagnostic processing, and the canonical support address. Confirm the mailbox is monitored and reconcile the Play Data safety declaration with the configured release.
