# TUNU MVP Handover

**Repository:** `gitaucode/violet-dating`  
**Working branch:** `astra-review-wip`  
**UI rollback branch:** `astra-review-wip-pre-reference-ui`  
**Production branch:** `main`  
**Public brand:** TUNU  
**Canonical domain:** `jointunu.com`  
**Stack:** Next.js App Router, React, TypeScript, Better Auth, Cloudflare/OpenNext, D1, R2

## Branch and merge status

The current reference-based authenticated-app redesign lives only on `astra-review-wip`.

A rollback branch, `astra-review-wip-pre-reference-ui`, preserves the exact state from before this redesign started.

Do **not** merge the redesign into `main` until the mobile visual review and functional smoke test are complete. The production branch has intentionally not been changed by this redesign work.

The user reported completing a local `npm run build` after pulling the redesign. GitHub currently has no CI status check attached to the redesign branch, so a clean production build should still be repeated before any merge.

## Brand decision

The product was previously developed under the working name Violet. The public product is now **TUNU** and the public domain is **jointunu.com**.

Do not rename deployed infrastructure just to make internal identifiers match the public brand. The repository name, Cloudflare Worker name, D1 database name `violet-db`, and R2 bucket name `violet-profile-photos` are intentionally retained because changing them can break bindings or create unnecessary migration work.

The public visual identity remains cream, plum, coral and lilac. Internal legacy identifiers may remain where they are not exposed to users.

## Current UI direction

The authenticated `/app/*` experience is now being treated as a **mobile-first web app/PWA UI**, not as a responsive continuation of the marketing website.

The approved design target is the five-screen mobile reference supplied on 2026-09-12. The goal is to reproduce its product structure and visual language closely while keeping TUNU's existing data model and functionality.

The reference-driven redesign currently covers:

- **Discover:** immersive portrait-led profile card, details over photography on mobile, compact app-bar filtering, swipeable photo carousel, circular Pass / Intro / Interested actions.
- **Interests:** compact mobile density, segmented incoming/outgoing control, simplified profile presentation.
- **Matches:** recent-match avatar strip plus compact match/conversation list.
- **Messages:** compact conversation list, search, All/Unread filters, unread badges and a mobile conversation view.
- **Profile:** compact profile-completion treatment, denser photo grid, profile tabs and simplified editing/settings presentation.
- **App shell:** attached mobile bottom navigation and a simpler mobile top app bar instead of floating card-style navigation.

Do not reintroduce the discarded heavy-shadow/tactile-card experiment. The reference redesign intentionally moves away from excessive floating rounded containers and uses photography, density, hierarchy and interaction to create the app feel.

## Current product state

The core dating MVP is implemented:

- email/password signup and login with Better Auth
- onboarding and profile creation
- profile photos and privacy controls
- Discover with age, distance and private-photo preferences
- interests, Pass and Interested actions
- optional TUNU-written introductions before matching
- mutual matching
- full member profiles from Interests and Matches
- Matches
- DB-backed messaging, unread/read state and notifications
- blocking, reporting and unmatching
- profile editing, prompts, interests and photo management
- Settings and sign out
- desktop and mobile navigation

The redesign is intended to change presentation and interaction only. It does not require a D1 schema migration or a backend rewrite.

## Authentication

Better Auth uses Cloudflare D1. Email verification and password-reset flows are implemented.

Transactional email delivery is designed for Resend, but **Resend is not configured yet**. Until both values below exist, email verification is not enforced so current development/test accounts remain usable:

```text
RESEND_API_KEY=...
TUNU_EMAIL_FROM=TUNU <auth@jointunu.com>
```

See `AUTH_STATUS.md` for setup and QA details.

## Deployment and production domain

`jointunu.com` is already attached to the Cloudflare Worker and has served the application successfully. `www.jointunu.com` redirects to the root domain.

The Worker is connected to the GitHub repository for builds, but the redesign should not be allowed to reach production through `main` until it is explicitly approved.

An older Cloudflare Pages project may still exist from the earlier deployment setup. Do not remove it until the Worker Git deployment path is confirmed stable and no longer depends on it.

## Important environment warning

`wrangler.jsonc` currently points D1 and R2 bindings at remote resources. Local development can therefore modify live data.

Do **not** run `scripts/qa-local.mjs` while bindings are remote. That QA script is intentionally unsafe against production data.

## Core dating loop to verify before beta

Use two controlled accounts and test:

1. Signup and onboarding for both users.
2. Discover from account A.
3. A shows interest in B.
4. B sees A under Interests.
5. B opens A's full profile and shows interest back.
6. Match celebration appears with the correct profile photos.
7. Match appears under Matches for both users.
8. A sends B a message.
9. B receives it, replies, and read/unread state behaves correctly.
10. Test Unmatch, Block and Report.
11. Verify private photos stay protected before match and after access is revoked.
12. Check all five redesigned mobile screens against the approved reference at real phone width.

## Auth QA still pending

After Resend is configured:

1. Create a new account.
2. Receive verification email.
3. Verify email and reach onboarding.
4. Log out and log back in.
5. Request password reset.
6. Receive reset email.
7. Set a new password.
8. Confirm old password fails and new password works.
9. Confirm other sessions are revoked after reset.

## Current technical cleanup items

- Repeat a clean production build before merging the redesign.
- Perform the two-account runtime QA above.
- Complete screenshot-by-screenshot mobile visual QA for Discover, Interests, Matches, Messages and Profile.
- Verify mobile messaging with the browser keyboard open.
- Verify the redesigned Discover controls remain usable with one photo, six photos, long names and no interests.
- Review upload replacement behavior when file MIME/type changes because replacement currently reuses an existing R2 key.
- Withdrawal removes the outgoing interest/introduction but older introduction notifications may remain until separately cleaned up.
- Withdrawing an interest does not currently create a cooldown/pass, so the person may become discoverable again.
- Repeated introduction attempts should be checked for duplicate-notification behavior.
- Match celebration still needs an accessibility pass for initial focus/focus trapping.
- Continue replacing any remaining browser-native confirmation UI found during QA.
- Review rate limiting for messages, introductions, interests, reports and uploads before public launch.

## Rebrand rules going forward

Use **TUNU** for public-facing text, metadata, transactional email, documentation and marketing.

Use `tunu` for the lowercase wordmark.

Use **jointunu.com** as the canonical domain.

Do not reintroduce the retired Violet name in public UI or copy. Internal legacy infrastructure identifiers can remain until there is a deliberate migration plan.

## Release threshold

Do not call TUNU public-launch ready until:

- production build succeeds
- reference-based mobile UI is approved screen by screen
- two-user core flow passes end to end
- auth/session edge cases pass
- messaging passes both directions
- private-photo permission rules pass
- Block/Report/Unmatch pass
- mobile layouts and keyboard states are checked
- Resend verification/reset email flow is configured and tested
- production deployment settings are verified

Until then, TUNU is suitable for controlled testing and beta preparation, not an unsupervised public launch.
