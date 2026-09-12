# TUNU MVP Handover

**Repository:** `gitaucode/violet-dating`  
**Working branch:** `astra-review-wip`  
**Public brand:** TUNU  
**Canonical domain:** `jointunu.com`  
**Stack:** Next.js App Router, React, TypeScript, Better Auth, Cloudflare/OpenNext, D1, R2

## Brand decision

The product was previously developed under the working name Violet. The public product is now **TUNU** and the intended public domain is **jointunu.com**.

Do not rename deployed infrastructure just to make the internal identifiers match the public brand. The repository name, Cloudflare worker name, D1 database name `violet-db`, and R2 bucket name `violet-profile-photos` are intentionally retained for now because changing them can break bindings or require unnecessary migration work.

The current cream, plum, coral and lilac visual system is retained. The rebrand is a name/domain change, not a visual redesign.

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

## Authentication

Better Auth uses Cloudflare D1. Email verification and password-reset flows are implemented.

Transactional email delivery is designed for Resend, but **Resend is not configured yet**. Until both values below exist, email verification is not enforced so current development/test accounts remain usable:

```text
RESEND_API_KEY=...
TUNU_EMAIL_FROM=TUNU <auth@jointunu.com>
```

See `AUTH_STATUS.md` for setup and QA details.

## Important environment warning

`wrangler.jsonc` currently points D1 and R2 bindings at remote resources. Local development can therefore modify live data.

Do **not** run `scripts/qa-local.mjs` while bindings are remote. That QA script asserts local-only bindings and is intentionally unsafe to run against production data.

## Core dating loop to verify before beta

Use two controlled accounts and test:

1. Signup and onboarding for both users.
2. Discover from account A.
3. A shows interest in B.
4. B sees A under Interests.
5. B opens A's full profile and shows interest back.
6. Match celebration appears.
7. Match appears under Matches for both users.
8. A sends B a message.
9. B receives it, replies, and read/unread state behaves correctly.
10. Test Unmatch, Block and Report.
11. Verify private photos stay protected before match and after access is revoked.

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

- Run a clean production build after the rebrand and latest feature changes.
- Perform the two-account runtime QA above.
- Verify mobile messaging with the browser keyboard open.
- Review upload replacement behavior when file MIME/type changes because replacement currently reuses an existing R2 key.
- Withdrawal removes the outgoing interest/introduction but older introduction notifications may remain until separately cleaned up.
- Withdrawing an interest does not currently create a cooldown/pass, so the person may become discoverable again.
- Continue replacing any browser-native confirmations if one is found during QA.

## Rebrand rules going forward

Use **TUNU** for public-facing text, metadata, transactional email, documentation and marketing.

Use `tunu` for the lowercase wordmark.

Use **jointunu.com** as the canonical domain.

Do not reintroduce the retired Violet name in public UI or copy. Internal legacy infrastructure identifiers can remain until there is a deliberate migration plan.

## Release threshold

Do not call TUNU public-launch ready until:

- production build succeeds
- two-user core flow passes end to end
- auth/session edge cases pass
- messaging passes both directions
- private-photo permission rules pass
- Block/Report/Unmatch pass
- mobile layouts are checked
- Resend verification/reset email flow is configured and tested
- production domain and deployment settings are verified

Until then, TUNU is suitable for controlled testing and beta preparation, not an unsupervised public launch.
