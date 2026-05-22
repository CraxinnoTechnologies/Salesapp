# CLAUDE.md

This file gives Claude Code working context for this repository. Read it at the start of every session before writing or modifying code.

When `sales-saas-spec.md` and this file disagree, the spec wins on **what** to build; this file wins on **how** to build it.

---

## What this project is

A multi-tenant SaaS for sales, leads, quotes, invoices, projects, and client portals. Full specification in `sales-saas-spec.md` at the repo root. Three-tier model: SuperAdmin (platform) → Companies (tenants) → Clients (end customers of Companies). Subdomain-based multi-tenancy on `{company}.yoursite.com`.

## Stack reference

| Layer | Choice |
|---|---|
| Framework | Next.js 15 (App Router, TypeScript) |
| DB / ORM | Postgres (Supabase) + Prisma |
| Auth | NextAuth/Auth.js |
| API | tRPC (not REST) |
| UI | shadcn/ui + Tailwind + Lucide + Manrope |
| Payments | Stripe (primary), Razorpay (India) |
| Email | Resend |
| Storage | Cloudflare R2 |
| Hosting | Vercel |

---

## How to work in this codebase

### Phase discipline

The spec is divided into Phases 0–6 in Section 10. **Do not bleed across phase boundaries in a single session.** If a user asks for "Phase 1," implement Phase 1 only, then stop and summarize.

If something from a later phase is genuinely required to make the current phase work, flag it and ask whether to scope-creep or stub it.

### When to ask vs proceed

**Ask the user when:**
- The spec is silent on something material (a UX choice, a default value, behavior in an edge case)
- A decision will be hard to reverse later (schema changes after real data exists, public URL formats)
- An action would touch real money, real customer data, or production
- Two previous instructions conflict

**Proceed without asking when:**
- The spec or this file directly answers it
- It's mechanical (naming a variable, picking a default for something the spec covers)
- It's a small refactor inside a file you're already editing

### Commit boundaries

Commit at logical units, not at session boundaries. Each commit should be revertable on its own. Use Conventional Commits:

- `feat(leads): add Kanban board with drag-and-drop`
- `fix(auth): correct session cookie domain for subdomain SSO`
- `chore(deps): bump prisma to 5.20`
- `refactor(credentials): extract decryption into single service`

Never `--force` push. Never commit secrets. Never commit `.env.local`.

---

## Architectural invariants — NEVER violate

These are the rules whose violation creates real incidents. They override convenience.

### 1. Tenant isolation

Every query against a tenant-scoped model **must** include `companyId` from the resolved request context. This is enforced by a Prisma extension at `lib/db.ts` — but the extension is the safety net, not the primary defense.

```ts
// ✅ Correct — companyId from context, explicit
const leads = await db.lead.findMany({
  where: { companyId: ctx.companyId, status: 'NEW' }
})

// ❌ Wrong — missing companyId
const leads = await db.lead.findMany({ where: { status: 'NEW' } })

// ❌ Wrong — companyId from user-controlled input
const leads = await db.lead.findMany({
  where: { companyId: input.companyId }  // input is untrusted
})
```

SuperAdmin operations that intentionally cross tenants must go through a clearly named helper (`adminDb` or similar) and never be reused for tenant code.

### 2. Credential handling

All reads and writes of `ProjectCredential.encryptedValue` go through `server/services/credentials.ts`. No other file decrypts. No other file calls `crypto.createDecipheriv` for credentials.

- Decrypted values **never** appear in: logs, error messages, list-endpoint responses, telemetry, client-side props, or any React component prop that gets serialized to the wire.
- Every reveal writes a `CredentialAccessLog` row.
- Every reveal requires a valid 2FA grant in the session.

When in doubt, return `null` and force a re-reveal.

### 3. Money is Decimal

All currency values stored as Prisma `Decimal`, manipulated as `Decimal` or string. Never `number`. Never `parseFloat`. Never `Math.*` on money.

```ts
import { Decimal } from '@prisma/client/runtime/library'
const total = new Decimal(subtotal).plus(tax)   // ✅
const total = subtotal + tax                    // ❌ if either is a float
```

### 4. Webhook signatures

Stripe and Razorpay webhook handlers **must** verify signatures before doing anything. If verification fails, return 400 and log the failure (without the body).

### 5. Secrets only via env

No API keys, master keys, or webhook secrets in source. No hardcoded fallbacks "for local dev." If a key is missing, fail loudly at boot.

### 6. Permissions checked at the boundary

Every tRPC procedure that touches tenant data must declare its required role(s) via `companyProcedure`, `roleProcedure([...])`, or `adminProcedure`. Never check roles inside the handler body as the only line of defense — use the typed wrapper so it shows up in code review.

---

## Coding conventions

### TypeScript

- `strict: true`. No `any`. Use `unknown` when type is genuinely unknown, then narrow.
- Prefer `type` over `interface` for data shapes. `interface` only when consumers may extend.
- All function signatures explicit. No relying on inference for exports.
- Prefer named exports. Default exports only for Next.js page/layout files where the framework requires it.

### React / Next.js

- **Server components by default.** Add `"use client"` only when you need state, effects, or browser APIs.
- Don't fetch data in client components — pass from server components, or use tRPC client hooks.
- Use `<Suspense>` boundaries for async server components.
- Avoid `useEffect` for data fetching. Use tRPC queries.
- Loading states via `loading.tsx` or `<Suspense>`. Error boundaries via `error.tsx`.

### Database / Prisma

- Schema changes always go through a migration: `prisma migrate dev --name <descriptive>`. Never edit a migration after it's been applied to a shared environment.
- Don't query Prisma from React Server Components directly when the same query is used elsewhere — wrap in a service in `server/services/`.
- Use `select` to avoid over-fetching. Don't return the whole row when only ID and name are needed.
- `findFirst` / `findUnique` results must be null-checked before use.
- Indexes: any field appearing in a `where` for a hot path needs an `@@index`.

### API / tRPC

- All internal data access goes through tRPC procedures in `server/routers/`.
- Procedure types: `publicProcedure` (no auth), `protectedProcedure` (any authed user), `companyProcedure` (authed + tenant context attached), `adminProcedure` (SuperAdmin only), `roleProcedure([...])` for finer-grained.
- Input validation via `zod`. Output schemas where consumer benefits.
- No REST routes for app data. REST handlers only for: webhooks, public share-token pages, OAuth callbacks, file upload signed URLs.

### Styling

- Tailwind only. No CSS modules, no `styled-components`, no inline `style={{}}` except for genuinely dynamic values (rare).
- Use design tokens: `bg-background`, `text-foreground`, `border-border`, `bg-card`, etc. Never `bg-[#000]` or arbitrary hex.
- Charts pull from `var(--chart-1)` through `var(--chart-5)`. Never hardcode chart colors.
- Spacing: stick to Tailwind defaults (`p-2 / p-4 / p-6 / p-8 / p-12 / p-16`). Arbitrary spacing (`p-[17px]`) is a smell.
- **Lime accent is reserved** for chart fills, positive analytics deltas, and explicit success states (paid, won, completed). Don't use it for nav, CTAs, or decoration.

### Icons

- Lucide React only. `import { ChevronRight } from 'lucide-react'`.
- No Remix Icon, no FontAwesome, no custom SVG unless design genuinely requires one (then ask first).

### Fonts

- Manrope via `next/font/google` in `app/layout.tsx`. Don't import Google Fonts via `<link>`.

### Forms

- `react-hook-form` + `zod` resolver. Validation messages from zod schemas, not inline strings.
- Submit handlers go through tRPC mutations. Optimistic updates where it matters (lead status changes, task completions, milestone toggles).

### Errors

- Throw `TRPCError` from procedures with appropriate codes (`UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `BAD_REQUEST`).
- Don't throw bare `Error` from services — wrap with context.
- Don't swallow errors. Either handle them or let them bubble.
- Log with `console.error` for now. Once Sentry is wired in Phase 6, use the Sentry SDK.

### Dates & times

- Store as `DateTime` (UTC) in Postgres. Display in user's local time via the `Intl` API or `date-fns-tz`.
- Never compare dates as strings.
- Never use `new Date().toISOString()` for "today" without considering timezones.

### Logging

- No `console.log` in committed code. Use `console.error` for real errors, `console.warn` for recoverable issues, nothing else.
- Never log: passwords, tokens, credential values, full request bodies on webhook handlers, full session objects.

---

## File organization

- **Pages and layouts** in `app/` per the spec's route map (Section 6).
- **Components** in `components/`, organized by domain (`components/leads/`, `components/quotes/`), with shared primitives in `components/ui/` (shadcn) and `components/layout/`.
- **Server-side logic** in `server/`:
  - `server/routers/` — tRPC routers, one per domain
  - `server/services/` — business logic, called from routers
  - `server/trpc.ts` — context, procedures, init
- **Shared utilities** in `lib/`:
  - `lib/db.ts` — Prisma client + tenant extension
  - `lib/auth.ts` — NextAuth config + session helpers
  - `lib/crypto.ts` — credential encryption primitives (only consumed by `server/services/credentials.ts`)
  - `lib/permissions.ts` — `can(user, action, resource)` helpers
  - `lib/tenant.ts` — subdomain resolution
  - `lib/payments/`, `lib/email/`, `lib/storage/` — third-party clients
- **Types** colocated with their domain. Truly shared types in `types/`.

If you're not sure where something goes, prefer the most specific location and refactor up if it gets reused.

---

## Naming

- Files: `kebab-case.tsx` for components, `camelCase.ts` for utilities and services.
- Components: `PascalCase`.
- Functions: `camelCase`.
- Constants: `UPPER_SNAKE_CASE`.
- DB columns / Prisma fields: `camelCase`. Enums: `UPPER_SNAKE_CASE`.
- Boolean variables / props: `is*`, `has*`, `can*`.
- Don't abbreviate unless the abbreviation is standard (`id`, `url`, `api`).

---

## Testing

- Unit tests with Vitest. Component tests with Testing Library. E2E with Playwright where needed.
- **Required coverage** (do not ship a phase without these):
  - Tenant isolation: query for Company A as a user from Company B returns empty/404, never a leak.
  - Auth guards: each tRPC procedure rejects unauthorized callers.
  - Credential encryption: round-trip encrypt/decrypt; reject with wrong key.
  - Webhook signature verification: reject mismatched signatures.
- Other tests are nice-to-have. Don't chase 100% coverage for its own sake.

---

## Definition of done (per phase)

Before declaring a phase complete:

1. All deliverables from the spec section are implemented.
2. Tenant isolation tests pass for any new tenant-scoped tables.
3. Lint and typecheck are clean.
4. Migrations committed; `prisma migrate deploy` runs clean from zero.
5. The phase's flows work end-to-end in local dev with at least two test Companies and three test Users.
6. Any new env vars added to `.env.example` with a one-line comment.
7. Spec updated if any decisions changed during the build.

---

## Anti-patterns to refuse

- **Don't bypass the tenant extension** "just for this one query."
- **Don't add a feature not in the spec** without asking.
- **Don't introduce a new dependency** without a clear reason. State the reason in the commit message.
- **Don't write a polyfill, helper, or wrapper** for something a well-established library already does.
- **Don't write `// TODO: fix this`** and leave it. Either fix it now or open a tracked issue.
- **Don't catch and ignore errors.**
- **Don't store sensitive data unencrypted.**
- **Don't trust `Host` headers, user IDs, or company IDs from request bodies** — always derive from the resolved session/tenant context.
- **Don't push to `main`** — work on branches.
- **Don't generate mock data or stub responses** in committed code. Use proper seed scripts in `prisma/seed.ts`.

---

## When stuck

If you genuinely don't know what the user wants:

1. Re-read the relevant spec section.
2. Re-read this file.
3. If still unclear, **stop and ask** with a specific question and 2–3 concrete options.

Don't proceed on assumption. That's a worse failure mode than pausing.

---

## Updating this file

When conventions change during the build, update this file in the same commit that introduces the change. Keep it short — every paragraph should earn its place. If a rule keeps getting violated, the rule probably needs to be clearer (or relaxed), not louder.
