# TUNU Paystack setup

TUNU uses Paystack in two billing modes for Kenya:

- **Card monthly**: recurring TUNU+ subscription using a Paystack monthly plan.
- **M-PESA 30 days**: one-time KES payment that grants 30 days of TUNU+ and does not auto-renew.

## 1. Create the monthly card plan

In the Paystack dashboard, create a plan with:

- Name: `TUNU+ Monthly`
- Currency: `KES`
- Amount: `KES 1,500` (`150000` in Paystack subunits)
- Interval: `monthly`
- No invoice limit

Copy the resulting `PLN_...` plan code.

The plan amount must stay aligned with `TUNU_PLUS_PRICES.KE` in `src/lib/tunu-plus.ts`.

## 2. Configure Cloudflare secrets

Set these on the `violet-dating` Worker:

```bash
npx wrangler secret put PAYSTACK_SECRET_KEY
npx wrangler secret put PAYSTACK_PLAN_KES_MONTHLY
```

Using a secret for the plan code is optional from a security perspective, but keeps runtime configuration together and avoids committing environment-specific Paystack identifiers.

Use Paystack **test** credentials first. Replace them with live credentials only after checkout and webhook testing succeeds.

## 3. Configure the webhook

In the Paystack dashboard, set the webhook URL to:

```text
https://jointunu.com/api/billing/paystack/webhook
```

Configure the URL separately for the Paystack test and live environments when applicable.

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

Test both flows:

1. Card monthly checkout
   - successful first payment
   - subscription appears in Member Billing
   - subscription appears in Admin → Payments
   - Paystack management link opens
2. M-PESA 30-day checkout
   - successful payment grants 30 days
   - transaction appears in Member Billing and Admin → Payments
3. Webhook retry/idempotency
   - replay a delivered event from Paystack
   - TUNU+ access must not be granted twice
4. Failed/abandoned checkout
   - no TUNU+ access is granted

The callback verifies the transaction as a fallback, but the webhook is the primary asynchronous payment signal.
