# External Deployment, Payments, Email and Domain Setup Guide

**Status:** Execution guide

**Version:** 0.1

**Date:** 22 November 2026

**Scope:** Finish the remaining external setup for Vercel, Supabase production, Paystack, Resend, domain/DNS, monitoring and launch sign-off.

## Rules before you start

- Never put secrets in chat, issues, docs, source code or `NEXT_PUBLIC_*` variables.
- Use separate Supabase projects, Paystack keys and Resend keys for Preview/Staging and Production.
- Production secrets belong in Vercel **Production** environment settings and a password manager only.
- Apply database migrations to staging first, then production.
- Do not use customer data in previews or UAT.
- Do not mark G3, G4, G5 or G6 complete until the evidence checklist at the end is filled in.

## Current state

Completed:

- Phase 1–4 implementation and stakeholder approvals.
- Supabase migrations `0001`–`0017` and RLS/storage/concurrency suites.
- Auth runtime UAT against `aurelia-hms-dev`.
- Basic structured logging and `/api/health`.

Still outstanding:

- Production Supabase project and staging/UAT project.
- Vercel project, environment variables and domain.
- Paystack integration routes, webhook and live merchant configuration.
- Resend/email delivery, templates and Supabase SMTP configuration.
- Domain DNS, HTTPS, final redirect and policy pages.
- Backups, monitoring, alerting and staff training.

## 1. Confirm decisions and accounts

1. Confirm the final public domain, for example `hotel-domain.example`, and whether `www` redirects to apex or apex redirects to `www`.
2. Confirm the hotel’s legal name, address, contact email, phone, tax settings and policy copy.
3. Confirm whether guests must confirm their email address before sign-in. Recommended: enabled.
4. Confirm the backup plan: daily backups are mandatory; PITR is required only if the owner accepts the cost/risk decision.
5. Confirm the on-call owner for deployment alerts.
6. Ensure access to these services:
   - GitHub repository: `https://github.com/Paul-Ben/HMS.git`
   - Vercel
   - Supabase
   - Paystack
   - Resend
   - Domain registrar/DNS host
   - Sentry or equivalent, if used
7. Create a shared secrets record with variable names and owners, but without secret values in the repository.

## 2. Prepare the repository

1. Create `develop` from `main` if it does not exist.
2. Protect `main` and `develop`:
   - require pull requests;
   - require green checks;
   - require at least one review;
   - block force pushes and branch deletion.
3. Confirm Node.js 22 is used in CI and Vercel.
4. Run local checks before any deployment:

```powershell
npm ci
npm run lint
npm run typecheck
npm run build
```

5. Review dependency advisories:

```powershell
npm audit
```

Do not run `npm audit fix --force` without reviewing breaking changes. Record the result in `CHANGELOG.md`.

## 3. Create Supabase staging and production projects

### 3.1 Project setup

1. Create `aurelia-hms-staging` for UAT.
2. Create `aurelia-hms-prod` for production.
3. Use the same region as the existing dev project where practical: `eu-west-1`.
4. Store each database password in the password manager at creation time.
5. Record each project ref in the secrets record.
6. Do not use production credentials in Vercel Preview or Development.

### 3.2 Apply migrations

Use the staging project first. From the repository root:

```powershell
npx --yes supabase migration list --remote=<STAGING_REF>
npx --yes supabase db push --remote=<STAGING_REF> --yes
```

Verify migrations `0001`–`0017` show matching Local and Remote versions.

Install pgTAP if it is not already installed:

```sql
create extension if not exists pgtap with schema extensions;
```

Run the suites:

```powershell
npx --yes supabase db query --remote=<STAGING_REF> --yes --file supabase/tests/rls.sql
npx --yes supabase db query --remote=<STAGING_REF> --yes --file supabase/tests/storage.sql
npx --yes supabase db query --remote=<STAGING_REF> --yes --file supabase/tests/concurrency.sql
```

Expected results:

| Suite | Expected |
|---|---|
| `rls.sql` | 32 assertions pass |
| `storage.sql` | all storage assertions pass |
| `concurrency.sql` | all concurrency assertions pass, including contested-room exclusion |

Repeat against `aurelia-hms-prod` only after staging passes and the release is approved.

### 3.3 Supabase production settings

1. Enable email/password auth.
2. Set Site URL to the final production domain after DNS is configured.
3. Add redirect URLs:
   - `http://localhost:3000/auth/callback` for local development;
   - `https://<staging-domain>/auth/callback` for staging;
   - `https://<production-domain>/auth/callback` for production.
4. Configure Supabase SMTP using Resend so auth emails, password resets and staff invites deliver from the hotel domain.
5. Confirm RLS is enabled on all user-facing tables.
6. Confirm storage buckets and private policies exist:
   - `public-media`
   - `room-images`
   - `guest-evidence`
   - `receipts`
   - `report-exports`
   - `staff-documents`
7. Enable daily backups. Decide and record whether PITR is enabled.
8. Take a manual snapshot immediately before the first production migration/deploy.

## 4. Configure Vercel

### 4.1 Import the repository

1. In Vercel, select **Add New → Project**.
2. Import `https://github.com/Paul-Ben/HMS.git`.
3. Use these settings:

| Setting | Value |
|---|---|
| Framework Preset | Next.js |
| Root Directory | `.` |
| Install Command | `npm ci` |
| Build Command | `npm run build` |
| Output Directory | default / `.next` |
| Node.js Version | 22 |
| Production Branch | `main` |

4. Enable preview deployments for pull requests.
5. Enable deployment protection for previews if unreleased work should not be public.

### 4.2 Environment variables

Add these in Vercel **Settings → Environment Variables**. Use `aurelia-hms-staging` values for Preview/Development and `aurelia-hms-prod` values for Production.

| Variable | Scope | Notes |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Public | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public | Supabase anon key |
| `NEXT_PUBLIC_APP_URL` | Public | Deployment URL; update after domain setup |
| `NEXT_PUBLIC_HOTEL_NAME` | Public | `Aurelia Hotel & Suites` unless final brand changes |
| `NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY` | Public | Test or live public key by environment |
| `SUPABASE_SERVICE_ROLE_KEY` | Secret | Server-only |
| `PAYSTACK_SECRET_KEY` | Secret | Server-only |
| `PAYSTACK_WEBHOOK_TOLERANCE_SECONDS` | Secret/config | Start with `300` |
| `RESEND_API_KEY` | Secret | Server-only |
| `EMAIL_FROM` | Config | Verified domain sender |
| `EMAIL_REPLY_TO` | Config | Hotel reply-to address |
| `CRON_SECRET` | Secret | Random value for cron endpoints |
| `SENTRY_DSN` | Secret/config | Optional |
| `LOG_LEVEL` | Config | `info` or stricter |
| `REPORT_SIGNING_SECRET` | Secret | Random value for report links/files |

Rules:

- Never put `SUPABASE_SERVICE_ROLE_KEY`, `PAYSTACK_SECRET_KEY`, `RESEND_API_KEY`, `CRON_SECRET` or `REPORT_SIGNING_SECRET` in `NEXT_PUBLIC_*`.
- Production values must be set only on the Production environment.
- `NEXT_PUBLIC_*` values are embedded at build time; redeploy without build cache after changing them.

### 4.3 Preview smoke test

1. Deploy a preview branch.
2. Deploy with build cache disabled after setting variables.
3. Open `/api/health`; expect `status: ok` and database check `ok`.
4. Check these routes:
   - `/`
   - `/rooms`
   - `/book`
   - `/login`
   - `/register`
   - `/forgot-password`
   - `/reset-password`
   - `/account`
   - `/dashboard`
   - `/invite`
5. Confirm anonymous protected routes render the 401 page.
6. Sign in with a test manager account and confirm role dashboards load.
7. Confirm a guest receives 403 on a staff dashboard.
8. Check browser console and Vercel runtime logs for uncaught errors.
9. Search client bundle/source output for secret names; none should appear.

## 5. Set up the custom domain and HTTPS

1. In Vercel project settings, open **Domains**.
2. Add the apex domain and the `www` subdomain.
3. Copy the DNS records Vercel displays. Do not guess A, AAAA or CNAME values.
4. In the DNS host:
   - add the Vercel-provided records;
   - remove conflicting existing A/CNAME records;
   - do not add wildcard records unless Vercel explicitly requires them.
5. Wait for Vercel to report valid configuration and issue certificates.
6. Choose one canonical host:
   - recommended: `www` redirects to apex, or apex redirects to `www`;
   - configure the redirect in Vercel, not with duplicate app routes.
7. Update `NEXT_PUBLIC_APP_URL` in Vercel for Preview and Production as appropriate.
8. Update Supabase Site URL and redirect URLs to the final domain.
9. Update Paystack webhook URLs to the final domain.
10. Update Resend domain and sender addresses to the final domain.
11. Redeploy without build cache.
12. Verify:
    - HTTP redirects to HTTPS;
    - the non-canonical host redirects correctly;
    - auth callback works on the final domain;
    - `/api/health` works on the final domain.

## 6. Configure Paystack

### 6.1 Complete before using live keys

The current application does not yet implement Paystack routes or email sending. Complete these code tasks first:

1. Server-side payment initialization that records a pending payment before redirecting the guest.
2. `/api/webhooks/paystack` using raw request body and HMAC SHA-512 verification with `PAYSTACK_SECRET_KEY`.
3. Webhook tolerance enforcement using `PAYSTACK_WEBHOOK_TOLERANCE_SECONDS`.
4. Idempotent processing so duplicate events do not create duplicate payments, receipts or ledger journals.
5. Amount, currency and reference verification against the server-side pending payment.
6. Exception handling for unknown references, late payments, amount mismatch and signature failure.
7. Paystack verification callback for successful returns.
8. Refund and transfer event handling if those features are enabled.
9. A production-safe switch that disables online payment initiation without breaking manual payment methods.

### 6.2 Test configuration

1. Create or verify the Paystack merchant account.
2. Complete business verification and settlement bank details.
3. Use test keys in Preview/Staging.
4. Add test public and secret keys to Vercel.
5. Subscribe the staging webhook to:
   - `charge.success`
   - `refund.processed` and `refund.failed`, if supported for the account
   - transfer events if transfers are used
6. Set the staging webhook URL to:

```text
https://<staging-domain>/api/webhooks/paystack
```

7. Test with Paystack test cards:
   - successful card payment;
   - failed payment;
   - duplicate webhook replay;
   - amount mismatch;
   - invalid signature;
   - late payment for an expired hold.
8. Confirm each successful payment creates exactly one payment row, one balanced ledger journal and one receipt.
9. Record evidence for G3.

### 6.3 Live cutover

1. Owner approves live merchant settings and settlement account.
2. Add live keys only to Vercel Production.
3. Set the production webhook URL to:

```text
https://<production-domain>/api/webhooks/paystack
```

4. Run one small live transaction approved by the owner.
5. Confirm settlement, ledger, receipt and webhook replay behavior.
6. Enable monitoring for signature failures and payment exceptions.

## 7. Configure Resend email

### 7.1 Domain verification

1. Create or verify the Resend account.
2. Add the sending domain, for example `mail.hotel-domain.example` or the apex domain.
3. Add the SPF, DKIM and DMARC records Resend provides.
4. Wait for verification to pass.
5. Use separate subdomains if marketing email is added later.

### 7.2 Supabase auth email

1. Create a Resend SMTP credential.
2. Add it to Supabase Auth SMTP settings for staging and production.
3. Set the sender to a verified address such as `Aurelia Hotel <no-reply@hotel-domain.example>`.
4. Test:
   - guest email confirmation;
   - password reset;
   - staff invitation;
   - invite acceptance callback.

### 7.3 Application email implementation

The app still needs email delivery code and templates. Implement:

1. Resend client using `RESEND_API_KEY`.
2. Outbox or delivery log with retry status.
3. Idempotency so webhook retries do not duplicate receipts.
4. Templates for:
   - booking confirmation;
   - payment receipt;
   - payment rejected/failed;
   - arrival reminder;
   - departure folio;
   - staff invitation;
   - password reset if not delegated to Supabase;
   - low-stock alert;
   - shift handover notification.
5. Bounce and complaint handling.
6. Plain-text alternatives and accessible HTML.

### 7.4 Email test checklist

1. Send each template to a controlled test inbox.
2. Confirm SPF, DKIM and DMARC pass.
3. Confirm links use `NEXT_PUBLIC_APP_URL` and the final domain.
4. Confirm no secrets or tokens appear in email logs.
5. Confirm retried events do not duplicate messages.

## 8. Configure cron and background jobs

1. Implement protected route handlers for scheduled jobs, checking `CRON_SECRET`.
2. Schedule these jobs with Vercel Cron or Supabase pg_cron:
   - reservation hold expiry every 5 minutes;
   - daily close snapshot;
   - low-stock sweep;
   - email outbox retry;
   - report/export cleanup if applicable.
3. Add `CRON_SECRET` to Vercel Production.
4. Configure Vercel Cron entries in `vercel.json` if using Vercel Cron.
5. Verify each job:
   - unauthorised call returns 401;
   - authorised call succeeds;
   - repeat call is idempotent;
   - failures alert the on-call owner.

## 9. Monitoring, logging and security

1. Add `SENTRY_DSN` if Sentry is used.
2. Configure uptime checks for:
   - `/`
   - `/api/health`
   - `/login`
   - payment webhook endpoint health probe, if available
3. Configure alerts for:
   - 5xx rate;
   - webhook signature failures;
   - unprocessed payment events older than 5 minutes;
   - email failure rate;
   - cron failures;
   - ledger imbalance;
   - negative stock attempts;
   - backup failures.
4. Confirm logs redact emails, tokens, passwords, cookies, sessions and secret keys.
5. Run a secret scan over the repository and recent commits.
6. Confirm Vercel Preview cannot access production Supabase or Paystack live keys.

## 10. Production release runbook

1. Freeze schema and feature changes for the release window.
2. Confirm staging checks are green:
   - lint;
   - typecheck;
   - build;
   - database suites;
   - auth smoke;
   - payment tests;
   - email tests.
3. Take a production database snapshot.
4. Apply production Supabase migrations using the production project ref.
5. Verify `supabase migration list --remote=<PROD_REF>` is fully matched.
6. Deploy production Vercel environment with production keys.
7. Confirm domain and HTTPS.
8. Run production smoke checks:
   - `/api/health`;
   - public pages;
   - anonymous 401/403 behavior;
   - owner and manager sign-in;
   - one controlled payment if G3 is approved;
   - one controlled email;
   - report export;
   - storage upload/download.
9. Watch logs and alerts for at least 30 minutes.
10. Record deployment SHA, migration versions and smoke evidence.
11. Obtain G5 production launch approval.

### Rollback

1. **Application only:** promote the previous Vercel deployment.
2. **Database:** prefer a forward fix. If destructive change requires rollback, restore the pre-deploy snapshot to a new project, validate it, then repoint env vars with owner approval.
3. **Payments:** disable online initiation while keeping manual methods available.
4. **Email:** pause sending and drain the outbox after fixing the cause.
5. Record the rollback decision and evidence in `CHANGELOG.md`.

## 11. Evidence checklist

### G3 — Payments

- [ ] Paystack merchant account verified.
- [ ] Test keys used in Preview/Staging only.
- [ ] Webhook signature verification implemented.
- [ ] Duplicate webhook replay is a no-op.
- [ ] Amount mismatch rejected.
- [ ] Invalid signature rejected.
- [ ] Ledger, receipt and payment rows reconcile.
- [ ] Live transaction approved and verified.

### G4 — UAT

- [ ] Full hotel scenario passes with seeded staff accounts.
- [ ] Guest booking and portal flow passes.
- [ ] Reception, housekeeping, laundry, kitchen, bar, waiter, accountant and owner dashboards pass.
- [ ] Direct-URL authorization attempts return 401/403.
- [ ] RLS direct API attempts are denied.
- [ ] Email delivery passes.
- [ ] Paystack test flow passes.
- [ ] Report exports pass.
- [ ] Mobile and accessibility checks pass.

### G5 — Production launch

- [ ] Production Supabase project created and migrations applied.
- [ ] Backups enabled and restore drill completed.
- [ ] Vercel production deployment green.
- [ ] Domain, HTTPS and canonical redirect verified.
- [ ] Production env vars separated from Preview.
- [ ] Monitoring and alerts live.
- [ ] Smoke tests passed.
- [ ] Legal pages, rates, taxes and policies approved.
- [ ] Rollback plan reviewed.

### G6 — Handover

- [ ] Runbooks updated.
- [ ] Staff accounts invited and roles verified.
- [ ] Owner read-only behavior confirmed.
- [ ] Secrets stored in password manager.
- [ ] Training delivered.
- [ ] Support contacts and escalation path recorded.

## 12. Common problems

| Problem | Fix |
|---|---|
| Vercel build passes but auth fails | Confirm Supabase URL/anon key are set for the environment and redeploy without cache. |
| `/api/health` reports database unavailable | Check service role key, Supabase project status and network restrictions. |
| Auth callback fails | Confirm Supabase Site URL and redirect URLs match the exact domain. |
| `NEXT_PUBLIC_*` value is stale | Redeploy without build cache. |
| Paystack webhook signature fails | Verify raw body handling; do not parse/re-serialize before HMAC verification. |
| Duplicate receipts after webhook replay | Add idempotency around event ID/reference before posting ledger/receipt rows. |
| Email lands in spam | Check SPF, DKIM, DMARC and sender domain alignment. |
| Vercel preview shows production data | Remove production keys from Preview immediately, rotate exposed keys and redeploy. |
| Migration mismatch | Run `npx supabase migration list --remote=<REF>` and apply only missing migrations. |
| Preview branching fails on free plan | Use a separate staging Supabase project instead of Supabase preview branches. |
