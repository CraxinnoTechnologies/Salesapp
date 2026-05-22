# Sales SaaS

Multi-tenant SaaS for sales, leads, quotes, invoices, projects, and client portals.

Source of truth for **what** to build: [`sales-saas-spec.md`](./sales-saas-spec.md).
Source of truth for **how** to build it: [`CLAUDE.md`](./CLAUDE.md).

## Phase 0 — what's wired

| Concern | Where |
|---|---|
| Next.js 15 + TypeScript + Tailwind v4 + shadcn preset `b3S8pzE7F` | `app/`, `app/globals.css`, `components/ui/` |
| Prisma schema (all models from spec §5) | `prisma/schema.prisma` |
| Tenant-scoping Prisma extension | `lib/db.ts` |
| Subdomain resolution + reserved list | `lib/tenant.ts` |
| Subdomain rewriting middleware | `middleware.ts` |
| Auth.js v5 (credentials + Google), DB sessions, parent-domain cookie | `lib/auth.ts` |
| Layout shells: marketing / admin / app / client | `app/(marketing)/`, `app/admin/`, `app/app/`, `app/app/client/` |
| Tests (unit + opt-in tenant isolation) | `tests/` |

## First-time setup

```bash
pnpm install
cp .env.example .env.local
# fill DATABASE_URL, DIRECT_URL, NEXTAUTH_SECRET, NEXT_PUBLIC_ROOT_DOMAIN at minimum

pnpm prisma generate
pnpm prisma migrate dev --name init
pnpm db:seed
pnpm dev
```

## Local subdomain testing

Browsers route `*.localhost` to `127.0.0.1`. Once the dev server is up:

- `http://localhost:3000` → marketing
- `http://admin.localhost:3000` → SuperAdmin console
- `http://acme.localhost:3000` → seeded tenant Acme
- `http://globex.localhost:3000` → seeded tenant Globex

The seed script provisions one SuperAdmin and two CompanyAdmins, all with password `Password123!`.

## Tests

```bash
pnpm test
```

The unit suite (subdomain parsing) runs unconditionally. The Prisma tenant
isolation suite under `tests/tenant-isolation.test.ts` is auto-skipped unless
`DATABASE_URL` is set; run it against a test database after
`prisma migrate deploy`.

## What's deliberately not in Phase 0

- Signup / login UI (Phase 1)
- Stripe / Razorpay subscriptions (Phase 1)
- Domain procedures (leads, quotes, projects, etc.) — Phases 2–4
- 2FA enrolment + credential reveal — Phase 4
- Analytics + leaderboard — Phase 5
