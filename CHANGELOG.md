# Changelog

All notable changes to this project are documented here. Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions follow Semantic Versioning.

## [Unreleased]

### Added
- Phase 1 documentation: PRD, FRS, NFR, RBAC matrix, business workflows, architecture, database/ERD, RLS matrix, UI inventory, roadmap, testing and deployment strategy, decisions/open questions.
- Phase 2 interactive prototype scaffold: Next.js 16, TypeScript, Tailwind v4, shadcn/ui, Recharts, TanStack Table, RHF/Zod.
- Complete public site, booking wizard, guest portal and ten dashboard personas with local sample-data workflows.
- Dashboard interactions for check-in/out, payment recording and verification, expense approvals, service-order progression, stock deduction and stock adjustment.
- Delivery tracker and acceptance criteria map.
- Supabase dev project, linked CLI setup, and initial identity/hotel plus rooms/housekeeping migrations.
- Guests, reservations, room holds with overlap exclusion constraint, cancellation policies and rate plans schema.
- Folios, bills, payments, refunds, receipts, exceptions, number sequences and double-entry financial ledger schema.
- Combined F&B, laundry and inventory schema with service-order transitions, stock movement stock sync and low-stock alerts.
- Staff shifts, assignments, attendance, handovers and append-only activity log schema.
- Read-only reporting views with security invoker enabled for rooms, folios, reservations, occupancy, revenue, stock and staff metrics.
- Baseline dev seed for hotel, departments, 10 roles, 85 permissions, role grants, settings, accounts, room catalog and shifts.
- Role/permission RLS helpers, grants and row policies across identity, rooms, reservations, billing, F&B, laundry, inventory and staff tables.
- GitHub Actions CI for lint, typecheck, build and local Supabase migration validation.
- pgTAP RLS suite with 32 assertions for anon, guest, staff, owner, duty segregation and service-only access.
- `npm run test:db` script and CI database test step.
- Core reservation/folio/payment/refund RPC fixes in `0013` and `0014`, including overpayment guards, closed-folio guards and checkout housekeeping task creation.
- Operational RPCs in `0015` for service orders, laundry orders and stock deduction rules, with actor-id and enum-cast fixes.
- Inventory and staff RPCs in `0016` for purchases, adjustments, usage, transfers, alerts, clock-in/out, attendance adjustments and shift handovers.
- Storage buckets, path-scoped object policies and security-definer helpers in `0017`.
- pgTAP storage suite with 15 assertions and concurrency/idempotency suite with 14 assertions, including contested-room exclusion.
- Supabase SSR browser/server clients, root proxy session refresh, environment helpers and structured JSON logging.
- Server actions and pages for sign-in, registration, password reset, password update, staff invitations and sign-out.
- Supabase auth callback, `requirePermission` route guards, dashboard access mapping and protected account/dashboard layouts.
- Status pages for 401/403/404/errors, loading boundaries, empty-state component and `/api/health`.
- Step-by-step external deployment runbook for Vercel, Supabase staging/production, Paystack, Resend, domain/DNS, monitoring and launch sign-off.
- Public booking flow backed by the database: availability search through the `get_available_rooms` RPC and reservation creation through `create_reservation`, exposed as server actions in `features/booking/actions.ts`.
- Booking wizard confirmation screen with the database reservation reference, authoritative total, required deposit and room-hold expiry.
- Hotel-timezone date helpers (`lib/booking/dates.ts`) with validation for past stays, minimum nights and maximum stay length.
- `HOTEL_CODE` and `NEXT_PUBLIC_HOTEL_TIMEZONE` environment helpers plus matching entries in `.env.example`.
- Migration `0018_fix_cancel_reservation.sql`: working `cancel_reservation` RPC that releases the room, voids the accommodation charges and reverses the ledger entry.
- Migration `0019_fix_void_adjustment_double_count.sql`: voids no longer double count, so a voided folio settles at zero instead of a negative balance.

### Changed
- Initial project setup.
- Phase 2 prototype marked complete and pending stakeholder review; sample-data counts reconciled with the seed data.
- Permission-based RLS checks now require an active staff profile so guest-role permission keys cannot grant staff-level row access.
- Negative stock is blocked unless `private.post_stock_movement()` receives an authorised override and reason.
- Remote dev migrations `0001`–`0017` are applied and in sync; synthetic operational RPC smoke passed.
- Clean migration replay verified on a temporary no-data Supabase project; all three pgTAP suites passed there before the project was deleted.
- Phase 4 foundation implemented; `npm run lint`, `npm run typecheck` and `npm run build` pass with Cache Components, Partial Prefetching and experimental auth interrupts enabled.
- G0, G1, G2 and Phase 4 stakeholder approval recorded.
- Public booking wizard no longer simulates a booking: it searches live availability, holds a concrete room, persists the reservation, guest, folio and accommodation bill, and shows the reference returned by the database.
- Home page availability search and the booking wizard default to a two-night stay calculated from the hotel timezone.
- Root layout now sets `data-scroll-behavior="smooth"` so Next.js 16 keeps overriding smooth scrolling during route transitions.

### Fixed
- `cancel_reservation` no longer fails with "FOR UPDATE cannot be applied to the nullable side of an outer join"; it locks the reservation row directly, releases the room hold and room assignment, and a second cancellation is rejected.
- Cancelling a reservation now voids the accommodation bill with a matching ledger reversal and closes the folio instead of leaving the guest liable for the whole stay.
- Voids no longer double count: a voided bill used to leave the folio with a negative balance because both the voided items and a posted discount adjustment were subtracted.
- `/dashboard/[role]` no longer raises "Next.js encountered the unstable value `Date.now()` while prerendering" or "Blocking Route". The Supabase auth client reads the clock while it loads a session, so `requireAuth()` now calls `await connection()` and protected routes render at request time instead of during a prerender.
- The dashboard role page no longer reads `params` outside `<Suspense>`, which removed the "URL data during prerendering or a navigation" validation error; the role-specific title is set client-side from the static layout metadata instead of `generateMetadata()`.
- The room detail page no longer reads `params` outside `<Suspense>`, so `/rooms/[slug]` no longer reports a URL-data validation error.
- Session-gated routes (`/dashboard`, `/dashboard/[role]`, `/account` and `/invite`) are marked `instant = false` so Next.js no longer tries to validate instant navigation for a route that must render at request time and can legitimately interrupt with a 401.
- The guest portal moved from a `"use client"` page into `components/account/guest-portal.tsx`, leaving `app/account/page.tsx` as a server component that can declare route segment config; the portal still renders the same interface.

### Known limitations
- Public booking requests are persisted but payment is not: Paystack capture, deposit payment, confirmation email and automatic hold expiry are still open, so a reservation stays pending until the team confirms it.
- Dashboard and guest-portal pages still use mocked data and local state; Paystack, email and exports are not wired.
- Full end-to-end hotel UAT for G4 is still pending; Phase 4 auth runtime checks passed against the dev Supabase project.
- G0, G1, G2 and Phase 4 stakeholder sign-off recorded on 22 November 2026; Q1–Q30 defaults still need reconfirmation before production.
- Local pgTAP execution requires Docker/Podman; remote project verification used `supabase db query --remote --file ...`.
- `npm audit` reports four moderate advisories; breaking `npm audit fix --force` was not run.

## [0.1.0] - 2026-11-20
- Project inception and specification.
