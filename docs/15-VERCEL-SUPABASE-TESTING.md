# Vercel + Supabase Test Deployment Guide

**Repo:** `https://github.com/Paul-Ben/HMS.git`

**Purpose:** Deploy the Next.js app to a Vercel preview deployment and verify the Supabase backend against a dedicated test project.

**Execution guide:** [External deployment, payments, email and domain setup](./16-EXTERNAL-SETUP.md)

**Rule:** Use test keys and a test Supabase project only. Do not point Vercel previews at production Supabase, Paystack live keys or production email credentials.

## Current state

The repository currently contains:

- the completed Next.js prototype and dashboard UI;
- Supabase migrations `0001`–`0017`;
- RLS, storage and concurrency pgTAP suites;
- environment-variable names documented in `.env.example`.

The application now reads Supabase environment variables for SSR clients, health checks and auth flows. A Vercel preview with test environment variables can verify the build, routes, `/api/health`, anonymous access handling and sign-in flows. Backend verification still requires applying migrations and running the pgTAP suites against a test Supabase project. Paystack and Resend routes remain future work; use the external setup guide when those integrations are implemented.

## 1. Choose test targets

Use these targets:

| Layer | Target |
|---|---|
| Git | `https://github.com/Paul-Ben/HMS.git`, branch `main` or a preview branch |
| Vercel | Preview deployment, not production |
| Supabase | Dedicated test project, not `aurelia-hms-prod` |
| Paystack | Test keys only, after payment routes exist |
| Email | Test Resend key or skip until email routes exist |

Do not use production database credentials in Preview or Development.

## 2. Create a Supabase test project

1. Sign in to Supabase.
2. Create a new project named `hms-test` or `aurelia-hms-test`.
3. Use a strong database password and store it in a password manager. Do not put it in chat, `.env.local`, GitHub or this guide.
4. Choose a region close to the Vercel deployment. `eu-west-1` is consistent with the existing dev project.
5. Wait until the project status is healthy.
6. Copy the test project reference ID from `https://supabase.com/dashboard/project/<TEST_REF>`.

Use `<TEST_REF>` in the commands below.

## 3. Keep the local dev project link unchanged

The local repo is linked to `aurelia-hms-dev`. Do not run `supabase link` against the test project unless you intend to switch the local link.

Prefer commands with `--remote=<TEST_REF>`:

```powershell
npx supabase migration list --remote=<TEST_REF>
```

If you do switch links, restore the dev link afterwards:

```powershell
npx supabase link --project-ref jhmphdgmoocamqywjbxx
```

## 4. Apply migrations to the test project

From the repository root:

```powershell
npx supabase login
npx supabase db push --remote=<TEST_REF> --yes
```

If the CLI prompts for the test database password, enter it at the prompt. Do not paste it into chat or commit it.

Expected output includes each migration from `0001_extensions.sql` through `0017_storage_policies.sql`, followed by:

```text
Finished supabase db push.
```

Verify migration state:

```powershell
npx supabase migration list --remote=<TEST_REF>
```

All rows from `0001` to `0017` should show matching Local and Remote versions.

## 5. Install pgTAP in the test project

Create a temporary file named `install-pgtap.sql` with this content:

```sql
create extension if not exists pgtap with schema extensions;
```

Run it:

```powershell
npx supabase db query --remote=<TEST_REF> --yes --file install-pgtap.sql
```

## 6. Run backend test suites

From the repository root:

```powershell
npx supabase db query --remote=<TEST_REF> --yes --file supabase/tests/rls.sql
npx supabase db query --remote=<TEST_REF> --yes --file supabase/tests/storage.sql
npx supabase db query --remote=<TEST_REF> --yes --file supabase/tests/concurrency.sql
```

Expected results:

| Suite | Expected output |
|---|---|
| `rls.sql` | `ok 32 - service role can insert gateway events` |
| `storage.sql` | `ALL STORAGE TESTS PASSED` |
| `concurrency.sql` | `ALL CONCURRENCY TESTS PASSED` |

The concurrency suite includes the contested-room test: one reservation wins, the second is rejected, and only one room hold exists.

## 7. Verify Supabase seed data

In the Supabase SQL Editor for the test project, run:

```sql
select id, code, name from public.hotels;
select key, name from public.roles order by name;
select count(*) as permission_count from public.permissions;
select code, name from public.financial_accounts order by code;
select name, public from storage.buckets order by name;
```

Expected:

- one seeded hotel, code `AUR`;
- 10 canonical roles;
- 85 permissions;
- the chart of accounts from `0010_baseline_seed.sql`;
- storage buckets including `public-media`, `room-images`, `guest-evidence`, `receipts`, `report-exports` and `staff-documents`.

## 8. Import the repository into Vercel

1. Go to the Vercel dashboard.
2. Select **Add New → Project**.
3. Import `https://github.com/Paul-Ben/HMS.git`.
4. Use these settings:

| Setting | Value |
|---|---|
| Framework Preset | Next.js |
| Root Directory | `.` |
| Install Command | `npm ci` |
| Build Command | `npm run build` |
| Output Directory | default / `.next` |
| Node.js Version | 22 |

5. Do not deploy to a custom production domain yet.
6. Click **Deploy**.
7. Wait for the build to finish.

The build can complete before Supabase environment variables are set, but authentication, protected pages and `/api/health` require the variables in section 9. Confirm the build is green, add the variables, then redeploy and open the preview URL.

## 9. Add Vercel environment variables

In the Vercel project, open **Settings → Environment Variables**.

Add these values to **Preview** and **Development** only:

| Variable | Value source | Scope |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase test project Project URL | Public |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase test project anon key | Public |
| `NEXT_PUBLIC_APP_URL` | Vercel preview URL | Public |
| `NEXT_PUBLIC_HOTEL_NAME` | `Aurelia Hotel & Suites` | Public |
| `NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY` | Paystack test public key, optional until payments are wired | Public |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase test project service role key | Server-only secret |
| `PAYSTACK_SECRET_KEY` | Paystack test secret key, optional until payments are wired | Server-only secret |
| `PAYSTACK_WEBHOOK_TOLERANCE_SECONDS` | `300` | Server-only |
| `RESEND_API_KEY` | Resend test key, optional until email is wired | Server-only secret |
| `EMAIL_FROM` | `Aurelia Hotel <reservations@example.com>` | Server-only |
| `EMAIL_REPLY_TO` | `reservations@example.com` | Server-only |
| `CRON_SECRET` | random secret | Server-only secret |
| `SENTRY_DSN` | optional | Server-only |
| `LOG_LEVEL` | `info` | Server-only |
| `REPORT_SIGNING_SECRET` | random secret | Server-only secret |

Rules:

- Never put `SUPABASE_SERVICE_ROLE_KEY`, `PAYSTACK_SECRET_KEY` or `RESEND_API_KEY` in a `NEXT_PUBLIC_*` variable.
- Do not add production keys to Preview.
- `NEXT_PUBLIC_*` values are embedded at build time, so you must redeploy after changing them.

## 10. Redeploy after setting variables

1. Open **Deployments**.
2. Choose the latest preview deployment.
3. Click **Redeploy**.
4. Disable **Use existing Build Cache**.
5. Redeploy.

This ensures `NEXT_PUBLIC_*` values are rebuilt into the client bundle.

## 11. Test the Vercel UI

Open the preview URL and check these routes:

```text
/
/rooms
/rooms/classic-queen
/book
/dining
/contact
/account
/dashboard
/dashboard/owner
/dashboard/manager
/login
/register
/forgot-password
/reset-password
/invite
/api/health
```

Protected pages should redirect anonymous visitors to `/login`. Sign in with an authorised staff account before checking `/account`, `/dashboard` and role dashboards. The dashboard role switcher is still a prototype control and does not grant Supabase permissions.

For each page:

1. Confirm it renders without a blank screen.
2. Open browser DevTools → Console.
3. Confirm there are no uncaught errors.
4. Confirm no secret names such as `service_role`, `SUPABASE_SERVICE_ROLE_KEY` or `PAYSTACK_SECRET_KEY` appear in Sources or network responses.
5. Confirm prototype interactions still work: booking steps, role switching, payment recording mock, service-order progress and stock adjustments.

## 12. Verify Vercel logs

In the Vercel deployment:

1. Open **Deployment → Build Logs** and confirm `npm run build` succeeded.
2. Open **Runtime Logs** and check for server errors while browsing the app.
3. Confirm the deployment uses Node 22 and the expected Git commit SHA.

## 13. Paystack and email testing status

Do not configure Paystack webhooks or Resend sending yet for live application flows. The current repo does not yet implement:

- `/api/webhooks/paystack`;
- server-side Paystack initialization and verification;
- receipt delivery;
- email templates and Resend sending.

When those routes exist, use:

```text
https://<vercel-preview-domain>/api/webhooks/paystack
```

with Paystack test keys only. Use a different webhook URL for staging and production.

## 14. GitHub Checks

For every PR:

1. Push to a branch and open a PR against `main`.
2. Confirm these GitHub Actions checks pass:
   - `app-checks`: `npm ci`, lint, typecheck, build;
   - `supabase-migrations`: migration replay and `supabase test db`.
3. Do not merge with failing checks.

## 15. Troubleshooting

| Problem | Fix |
|---|---|
| Vercel build fails but local build passes | Confirm Node 22, `npm ci`, `npm run build`, and that the imported repo/branch is correct. |
| `NEXT_PUBLIC_*` value looks stale | Redeploy without build cache. |
| `pgtap` errors in test project | Re-run the `install-pgtap.sql` step. |
| Migration mismatch | Run `npx supabase migration list --remote=<TEST_REF>` and apply missing migrations. |
| RLS test fails after schema edits | Re-run `rls.sql`, `storage.sql` and `concurrency.sql` before merging. |
| Vercel preview shows production data | Immediately remove production keys from Preview, rotate exposed keys and redeploy. |
| Supabase CLI uses temporary login role | That is expected when targeting a non-linked project while authenticated with `npx supabase login`. |

## 16. Cleanup

After testing:

1. Delete `install-pgtap.sql`.
2. If the test project is no longer needed, delete it from the Supabase dashboard or run:

   ```powershell
   npx supabase projects delete <TEST_REF> --yes
   ```

3. If you changed the local Supabase link, restore the dev link:

   ```powershell
   npx supabase link --project-ref jhmphdgmoocamqywjbxx
   ```

4. Remove or rotate any test keys that were accidentally exposed.
5. Keep the Vercel preview deployment only while it is needed.

## Sign-off checklist

- [ ] Supabase test project created and migrations `0001`–`0017` applied.
- [ ] `migration list` shows Local and Remote matching for `0001`–`0017`.
- [ ] RLS suite passes 32 assertions.
- [ ] Storage suite passes all assertions.
- [ ] Concurrency suite passes all assertions, including contested-room exclusion.
- [ ] Vercel preview build succeeds.
- [ ] Public and dashboard routes render without console errors.
- [ ] No secrets appear in client-side output.
- [ ] Test Supabase project, temporary files and temporary keys cleaned up when finished.
