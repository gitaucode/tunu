# TUNU Auth Status

_Last updated: 2026-09-12_

## Completed

- [x] Better Auth email/password authentication is wired to Cloudflare D1.
- [x] Signup and login flows are implemented.
- [x] Protected app routes require a valid session.
- [x] Incomplete profiles are redirected to onboarding.
- [x] Email-verification flow is implemented.
- [x] Verification links expire after 1 hour.
- [x] Verified users can continue into onboarding.
- [x] Forgot-password flow is implemented.
- [x] Reset-password flow is implemented.
- [x] Password-reset links expire after 1 hour.
- [x] Password reset revokes other active sessions.
- [x] TUNU-branded transactional email templates are implemented.
- [x] Auth remains usable when Resend is not configured. Email verification is only enforced when both Resend settings are present.

## Pending

- [ ] Create the TUNU Resend account.
- [ ] Verify the sending domain in Resend.
- [ ] Configure `jointunu.com` for transactional email sending.
- [ ] Choose the production sender address, for example `TUNU <auth@jointunu.com>`.
- [ ] Add the Resend API key to Cloudflare.
- [ ] Add the TUNU sender value to Cloudflare.
- [ ] Add the same values to local `.dev.vars` when testing auth email locally.
- [ ] Run the full auth email QA flow in production or preview.

## Resend configuration

TUNU expects these two environment values:

```text
RESEND_API_KEY=re_...
TUNU_EMAIL_FROM=TUNU <auth@jointunu.com>
```

The sender domain used by `TUNU_EMAIL_FROM` must be verified in Resend first.

### Production secrets

From the project directory, run:

```bash
npx wrangler secret put RESEND_API_KEY
```

Paste the Resend API key when prompted.

Then run:

```bash
npx wrangler secret put TUNU_EMAIL_FROM
```

Enter the verified sender, for example:

```text
TUNU <auth@jointunu.com>
```

### Local development

Copy `.dev.vars.example` to `.dev.vars` and fill in the real values:

```text
BETTER_AUTH_SECRET=your-local-secret
RESEND_API_KEY=re_...
TUNU_EMAIL_FROM=TUNU <auth@jointunu.com>
```

Do not commit `.dev.vars` or production secrets.

## Behavior before Resend is configured

Until both `RESEND_API_KEY` and `TUNU_EMAIL_FROM` exist:

- signup and login continue to work normally;
- email verification is not required;
- verification emails are not sent;
- password-reset emails are not available.

This keeps current development and test accounts usable while Resend setup is pending.

## Behavior after Resend is configured

Once both values are present:

- new email/password accounts must verify their email;
- verification emails are sent automatically;
- verification links expire after 1 hour;
- forgot-password sends a secure reset link;
- reset links expire after 1 hour;
- resetting a password revokes the user's other sessions.

## QA checklist after Resend setup

- [ ] Create a brand-new account.
- [ ] Confirm the verification email arrives.
- [ ] Open the verification link.
- [ ] Confirm the member is signed in and reaches onboarding.
- [ ] Log out and log back in.
- [ ] Request a password reset.
- [ ] Confirm the reset email arrives.
- [ ] Set a new password.
- [ ] Confirm the old password no longer works.
- [ ] Confirm the new password works.
- [ ] Confirm another existing session is revoked after reset.

## Database

No new database migration is required for this auth-email work. Better Auth's existing `verification` table already supports verification and password-reset tokens.
