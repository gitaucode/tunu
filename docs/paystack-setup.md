# TUNU Paystack setup

TUNU uses Paystack for Kenya in two billing modes:

- **Card subscriptions**: weekly, monthly, or annual recurring TUNU+ access.
- **M-PESA prepaid**: 7, 30, or 365 days of TUNU+ with no automatic renewal.

## 1. Create the three recurring card plans

Create these plans in Paystack:

### TUNU Plus Weekly

- Currency: `KES`
- Amount: `KES 450`
- Interval: `weekly`
- No invoice limit

### TUNU Plus Monthly

- Currency: `KES`
- Amount: `KES 1,500`
- Interval: `monthly`
- No invoice limit

### TUNU Plus Annually

- Currency: `KES`
- Amount: `KES 14,000`
- Interval: `annually`
- No invoice limit

Copy each resulting `PLN_...` plan code.

## 2. Configure Cloudflare secrets

Set the Paystack test secret key first:

```bash
npx wrangler secret put PAYSTACK_SECRET_KEY
```

Then set the three plan codes:

```bash
npx wrangler secret put PAYSTACK_PLAN_KES_WEEKLY
npx wrangler secret put PAYSTACK_PLAN_KES_MONTHLY
npx wrangler secret put PAYSTACK_PLAN_KES_ANNUAL
```

Paste the matching `PLN_...` value when Wrangler prompts for each secret.

Plan codes are not payment credentials, but keeping them in Worker configuration means test/live Paystack environments can be switched without changing source code.

Use Paystack **test** credentials first. Replace them with live credentials only after checkout and webhook testing succeeds.

## 3. Configure the webhook

In the Paystack dashboard, set the test webhook URL to:

```text
https://jointunu.com/api/billing/paystack/webhook
```

Configure the live webhook separately when TUNU moves to Paystack live mode.

TUNU validates `x-paystack-signature` before processing events.

## 4. Apply the database migration

```bash
npm run db:migrate:remote
```

Migration `0017_paystack_billing.sql` adds:

- `billing_transactions`
- `billing_subscriptions`
- `billing_webhook_events`

## 5. Deploy

```bash
npm run deploy:app
```

## 6. Test before going live

Test the following flows:

1. Weekly card subscription
   - KES 450 first payment
   - 7 days of initial TUNU+ access
   - recurring subscription appears in Member Billing
2. Monthly card subscription
   - KES 1,500 first payment
   - recurring subscription appears in Member Billing
3. Annual card subscription
   - KES 14,000 first payment
   - annual subscription appears in Member Billing
4. M-PESA prepaid
   - KES 450 grants 7 days
   - KES 1,500 grants 30 days
   - KES 14,000 grants 365 days
   - no automatic renewal
5. Subscription management
   - Paystack management link opens for an active card subscription
6. Webhook retry/idempotency
   - replay a delivered event from Paystack
   - TUNU+ access must not be granted twice
7. Failed or abandoned checkout
   - no TUNU+ access is granted

The callback verifies the transaction as a fallback, while the webhook handles asynchronous payment and subscription events.
