# Operations runbook

Phase 6 launch-prep notes. Keep this short and current — every paragraph
should earn its place.

## Health check

`GET /api/health` returns 200 + JSON when the app + DB are reachable, 503
when the DB ping fails. Wire to your uptime monitor (e.g. UptimeRobot,
BetterStack) for production.

```bash
curl -s https://yoursite.com/api/health | jq
```

## Backups

**Supabase** runs daily managed backups automatically. Retention depends on
the plan:

- Free tier — 1 day rolling
- Pro tier — 7 days, point-in-time recovery to any second in the last 7 days
- Team / Enterprise — longer retention windows

To restore: Supabase dashboard → Database → Backups → pick a point in time
and click Restore. This creates a new database; you then swap the
`DATABASE_URL`/`DIRECT_URL` in production secrets and redeploy.

**What we add on top**: nothing yet. If you outgrow Supabase's window,
add a nightly `pg_dump` to S3/R2 via a scheduled function. Don't roll your
own backup until you've actually filled the managed window — most teams
never do.

## Observability

| Concern | How it's wired | Env vars to flip on |
|---|---|---|
| Errors (server + browser) | `@sentry/nextjs`, configs at repo root | `SENTRY_DSN` (server + edge), `NEXT_PUBLIC_SENTRY_DSN` (browser) |
| Product analytics (client) | `posthog-js` via `PostHogProvider` | `NEXT_PUBLIC_POSTHOG_KEY`, optional `NEXT_PUBLIC_POSTHOG_HOST` |
| Product analytics (server) | `posthog-node` via `lib/observability/posthog-server.ts` | `POSTHOG_KEY` (private) or reuses `NEXT_PUBLIC_POSTHOG_KEY` |

All four are inert without the env vars — no SDK code initialises, no
network calls. You can ship without keys and add them later with no code
change.

## Webhook signing secrets

Every webhook endpoint verifies signatures **before** acting on the
payload (see CLAUDE.md invariant #4):

- Stripe — `STRIPE_WEBHOOK_SECRET`, configured at
  `dashboard.stripe.com → Developers → Webhooks → endpoint signing secret`
- Razorpay — `RAZORPAY_WEBHOOK_SECRET`, configured under
  `Razorpay dashboard → Settings → Webhooks`

For local dev with Stripe: `stripe listen --forward-to localhost:3000/api/webhooks/stripe`
prints a `whsec_…` to drop into `.env.local`.

## Cleanup tasks

- **Smoke-test tenants** accumulate when you run `pnpm vitest run tests/integration/smoke.test.ts`
  multiple times — each run provisions `smoke-<unix-ms>.*`. Run
  `pnpm cleanup:smoke` to delete them all in one shot.

## Pre-launch checklist

- [ ] Rotate the DB password that's currently in this transcript (Supabase → Project Settings → Database → Reset password)
- [ ] Rotate the Stripe test keys before promoting to live keys
- [ ] Verify a real sending domain in Resend; update `EMAIL_FROM`
- [ ] Provision Stripe Products + Prices, set `STRIPE_BASE_PRICE_ID` / `STRIPE_PER_SEAT_PRICE_ID`
- [ ] Set up the Stripe webhook endpoint with the production URL
- [ ] Configure Sentry + PostHog with real DSN/keys
- [ ] Enable Supabase point-in-time recovery (Pro tier)
- [ ] Confirm uptime monitor pings `/api/health` from your production region
- [ ] Configure wildcard DNS `*.yoursite.com` → Vercel/your host
- [ ] Confirm wildcard SSL certificate is issued
