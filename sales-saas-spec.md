# Sales SaaS — Technical Spec (v1)

> Multi-tenant CRM + Sales + Quotes + Invoices + Projects + Client Portal
> Status: pre-design, pre-code. Decisions locked in. Pending: design theme, then implementation.

---

## 1. Overview

A three-tier multi-tenant SaaS platform:

- **Platform layer (you)** — SuperAdmin owns the portal, sells subscriptions, manages plans and Companies.
- **Tenant layer (Companies)** — businesses that subscribe to run their sales and delivery operations: capturing leads, sending quotes, invoicing, managing projects, tracking team performance.
- **Client portal** — each Company's own customers get scoped, read-mostly access to their projects, milestones, and invoices.

Scale target year one: 50–100 Companies × ~12 users each ≈ 1,500 users. Single Postgres instance, shared-schema multi-tenancy.

---

## 2. Tech Stack (locked)

| Concern | Choice |
|---|---|
| Framework | Next.js 15 (App Router) |
| Language | TypeScript |
| Database | Postgres (Supabase managed) |
| ORM | Prisma |
| Auth | NextAuth / Auth.js |
| Hosting | Vercel |
| File storage | Cloudflare R2 |
| Email (transactional) | Resend |
| Payments (primary, global) | Stripe |
| Payments (India, INR) | Razorpay |
| PDF generation | React-PDF (in-app, no external service) |
| 2FA | TOTP (otpauth / speakeasy) |
| Credential encryption | AES-256-GCM (Node `crypto`) |

---

## 3. Architecture

### 3.1 Multi-tenancy model

Single Postgres database. Shared schema. Every tenant-scoped row carries a `companyId`. Tenant isolation is enforced by a Prisma extension/middleware that auto-injects `companyId` on every query against tenant-scoped models, and throws if the calling context has no resolved tenant.

The SuperAdmin role bypasses tenant scoping (it operates platform-wide). All other roles are tenant-bound.

### 3.2 Subdomain routing

- Wildcard DNS: `*.yoursite.com` → Vercel.
- Wildcard SSL handled automatically by Vercel.
- Next.js `middleware.ts` inspects the `Host` header on every request, extracts the subdomain, and rewrites the request internally:
  - `yoursite.com` → marketing routes
  - `admin.yoursite.com` → admin routes (SuperAdmin only)
  - `{company}.yoursite.com` → app routes (tenant context)
- Reserved subdomains blocked at signup: `www`, `app`, `admin`, `api`, `auth`, `mail`, `static`, `assets`.
- Tenant resolution: middleware looks up the Company by subdomain and attaches `companyId` to request headers (or a context). All downstream code reads it from there.

### 3.3 Auth flow

NextAuth/Auth.js handles sessions. Two strategies:

- **Credentials provider** for email + password (primary).
- **Google OAuth** (optional, easy add for v1).

Sessions are stored as JWTs (stateless) or DB sessions (Supabase) — recommend DB sessions for easy revocation. Cookie scoped to `.yoursite.com` (parent domain) so a logged-in user can move between `admin.yoursite.com` and `{company}.yoursite.com` without re-auth. Session payload includes `userId`, `companyId`, and `roles[]`.

On every request, middleware verifies session and confirms the user has access to the resolved tenant (their `companyId` matches the subdomain's Company, or they're SuperAdmin).

### 3.4 2FA

Separate from login. Used as **step-up authentication** for sensitive actions — specifically, viewing project credentials. Implementation:

- User enrolls TOTP once (any authenticator app — Google Authenticator, Authy, 1Password).
- Encrypted TOTP secret stored on `User.twoFactorSecret`.
- When user clicks "Reveal credential," they're prompted for a 6-digit code.
- On success, a short-lived 2FA token (10–15 min) is issued and stored in the session. Subsequent credential reveals within the window skip the prompt.

---

## 4. Roles & Permissions

### 4.1 Role definitions

| Role | Belongs to | Scope summary |
|---|---|---|
| `SUPER_ADMIN` | Platform | Manages all Companies, plans, subscriptions, platform billing |
| `COMPANY_ADMIN` | Company | Full access within their Company; manages users, billing, all data |
| `MANAGER` | Company | Full visibility (sales + delivery) within their Company |
| `SALES_REP` | Company | Their own leads and quotes; leaderboard position |
| `TEAM_MEMBER` | Company | Only projects they're assigned to; can edit milestones, tasks, files, credentials within those projects |
| `CLIENT` | Company (external) | Their own projects (read-mostly), milestones, client-visible updates/files, invoices |

A User can hold multiple roles via a `roles[]` array on the User model. Practical example: a senior account manager might be both `MANAGER` and `SALES_REP`.

### 4.2 Permission matrix

Notation: `C` create, `R` read, `U` update, `D` delete, `–` no access. Scope qualifier in parentheses.

| Resource | SuperAdmin | CompanyAdmin | Manager | SalesRep | TeamMember | Client |
|---|---|---|---|---|---|---|
| Companies | CRUD | R (own) | R (own) | – | – | – |
| Plans (platform) | CRUD | – | – | – | – | – |
| Subscriptions | CRUD | RU (own billing) | R (own) | – | – | – |
| Users (within Company) | CRUD | CRUD | R | R | R (project teammates) | – |
| Leads | – | CRUD | CRUD | CRUD (own) | – | – |
| Contacts | – | CRUD | CRUD | CRUD | R (linked projects) | R (self) |
| Quotes | – | CRUD | CRUD | CRUD (own) | R (linked projects) | R (own, via share link) |
| Invoices | – | CRUD | CRUD | R (own quotes) | R (assigned projects) | R (own) |
| Projects | – | CRUD | CRUD | R (linked) | R + U (assigned) | R (own) |
| Milestones | – | CRUD | CRUD | R | CRU (assigned) | R (own project) |
| Tasks | – | CRUD | CRUD | R | CRUD (assigned) | – |
| Credentials | – | CRUD (2FA) | CRUD (2FA) | – | CRUD (assigned, 2FA) | – |
| Project Updates | – | CRUD | CRUD | R | CRUD (assigned) | R (visibleToClient only) |
| Project Files | – | CRUD | CRUD | R | CRUD (assigned) | R (visibleToClient only) |
| Analytics (company) | R (all) | R (own) | R (own) | R (self) | – | – |
| Leaderboard | – | R | R | R | – | – |
| Settings — Company | – | CRUD | R | – | – | – |
| Settings — Profile | RU (self) | RU (self) | RU (self) | RU (self) | RU (self) | RU (self) |

Manager auto-sees all projects (per decision). TeamMember sees only assigned projects.

---

## 5. Database Schema (Prisma)

```prisma
// ============ Tenancy ============

model Company {
  id                  String         @id @default(cuid())
  subdomain           String         @unique
  name                String
  status              CompanyStatus  @default(ACTIVE)
  defaultCurrency     String         @default("USD")        // currency for new quotes/invoices
  country             String?                               // ISO 3166-1 alpha-2, e.g. "US", "IN"
  gstin               String?                               // Indian companies only, optional
  stripeCustomerId    String?                               // primary
  razorpayCustomerId  String?                               // India only
  createdAt           DateTime       @default(now())
  updatedAt           DateTime       @updatedAt

  users          User[]
  subscription   Subscription?
  leads          Lead[]
  contacts       Contact[]
  quotes         Quote[]
  invoices       Invoice[]
  projects       Project[]
  activities     Activity[]
}

enum CompanyStatus {
  ACTIVE
  SUSPENDED
  CANCELLED
}

model Plan {
  id              String        @id @default(cuid())
  name            String        @unique               // "Starter", "Growth", "Pro" (v1: just "Starter")
  basePrice       Decimal                             // $29 — covers includedSeats
  includedSeats   Int                                 // 5 in the launch plan
  extraSeatPrice  Decimal                             // $3 per seat above includedSeats
  currency        String        @default("USD")
  billingPeriod   BillingPeriod @default(MONTHLY)
  trialDays       Int           @default(14)
  features        Json                                // feature flags as JSON
  isActive        Boolean       @default(true)
  createdAt       DateTime      @default(now())

  subscriptions   Subscription[]
}

enum BillingPeriod {
  MONTHLY
  YEARLY
}

model Subscription {
  id                     String              @id @default(cuid())
  companyId              String              @unique
  company                Company             @relation(fields: [companyId], references: [id])
  planId                 String
  plan                   Plan                @relation(fields: [planId], references: [id])
  status                 SubscriptionStatus
  seatCount              Int                 @default(1)        // billed seats; recomputed on user add/remove
  currency               String              @default("USD")    // matches Plan, locked at subscription creation
  trialEndsAt            DateTime?                              // null after trial ends
  currentPeriodStart     DateTime
  currentPeriodEnd       DateTime
  cancelAt               DateTime?
  stripeSubscriptionId   String?                                // primary
  razorpaySubscriptionId String?                                // India only
  createdAt              DateTime            @default(now())
  updatedAt              DateTime            @updatedAt
}

enum SubscriptionStatus {
  TRIALING
  ACTIVE
  PAST_DUE
  CANCELLED
  EXPIRED
}

// ============ Users ============

model User {
  id                String    @id @default(cuid())
  email             String    @unique
  name              String
  passwordHash      String?
  image             String?
  roles             Role[]                          // multi-role
  companyId         String?
  company           Company?  @relation(fields: [companyId], references: [id])

  // 2FA
  twoFactorEnabled  Boolean   @default(false)
  twoFactorSecret   String?                         // encrypted

  // Auth.js relations
  accounts          Account[]
  sessions          Session[]

  // Domain relations
  assignedLeads        Lead[]                @relation("AssignedLeads")
  authoredQuotes       Quote[]               @relation("AuthoredQuotes")
  projectMemberships   ProjectMember[]
  projectUpdates       ProjectUpdate[]
  uploadedFiles        ProjectFile[]         @relation("UploadedFiles")
  addedCredentials     ProjectCredential[]   @relation("AddedCredentials")
  credentialAccessLogs CredentialAccessLog[]
  activities           Activity[]

  createdAt         DateTime  @default(now())
  updatedAt         DateTime  @updatedAt
}

enum Role {
  SUPER_ADMIN
  COMPANY_ADMIN
  MANAGER
  SALES_REP
  TEAM_MEMBER
  CLIENT
}

// NextAuth/Auth.js tables (standard)
model Account { /* ... standard Auth.js schema ... */ }
model Session { /* ... standard Auth.js schema ... */ }
model VerificationToken { /* ... standard Auth.js schema ... */ }

// ============ Sales pipeline ============

model Lead {
  id            String     @id @default(cuid())
  companyId     String
  company       Company    @relation(fields: [companyId], references: [id])
  contactId     String?
  contact       Contact?   @relation(fields: [contactId], references: [id])
  source        String?
  status        LeadStatus @default(NEW)
  value         Decimal?
  assignedToId  String?
  assignedTo    User?      @relation("AssignedLeads", fields: [assignedToId], references: [id])
  notes         String?
  createdAt     DateTime   @default(now())
  updatedAt     DateTime   @updatedAt
  closedAt      DateTime?

  quotes        Quote[]

  @@index([companyId, status])
  @@index([assignedToId])
}

enum LeadStatus {
  NEW
  CONTACTED
  QUALIFIED
  PROPOSAL
  NEGOTIATION
  WON
  LOST
}

model Contact {
  id            String   @id @default(cuid())
  companyId     String
  company       Company  @relation(fields: [companyId], references: [id])
  name          String
  email         String?
  phone         String?
  organization  String?
  notes         String?
  // Optional link to a Client User (so a Contact can log into the portal)
  clientUserId  String?  @unique
  createdAt     DateTime @default(now())
  updatedAt     DateTime @updatedAt

  leads     Lead[]
  quotes    Quote[]
  invoices  Invoice[]
  projects  Project[]

  @@index([companyId])
}

model Quote {
  id           String      @id @default(cuid())
  companyId    String
  company      Company     @relation(fields: [companyId], references: [id])
  leadId       String?
  lead         Lead?       @relation(fields: [leadId], references: [id])
  contactId    String
  contact      Contact     @relation(fields: [contactId], references: [id])
  authorId     String
  author       User        @relation("AuthoredQuotes", fields: [authorId], references: [id])
  quoteNumber  String                                                  // human-readable, per company
  status       QuoteStatus @default(DRAFT)
  subtotal     Decimal
  taxAmount    Decimal     @default(0)
  total        Decimal
  currency     String      @default("USD")
  validUntil   DateTime?
  acceptedAt   DateTime?
  rejectedAt   DateTime?
  shareToken   String?     @unique                                     // public link
  notes        String?
  termsText    String?
  createdAt    DateTime    @default(now())
  updatedAt    DateTime    @updatedAt

  items     QuoteItem[]
  invoices  Invoice[]
  project   Project?

  @@unique([companyId, quoteNumber])
  @@index([companyId, status])
}

enum QuoteStatus {
  DRAFT
  SENT
  VIEWED
  ACCEPTED
  REJECTED
  EXPIRED
}

model QuoteItem {
  id          String  @id @default(cuid())
  quoteId     String
  quote       Quote   @relation(fields: [quoteId], references: [id], onDelete: Cascade)
  description String
  qty         Decimal
  unitPrice   Decimal
  total       Decimal
  order       Int
}

// ============ Invoicing ============

model Invoice {
  id            String        @id @default(cuid())
  companyId     String
  company       Company       @relation(fields: [companyId], references: [id])
  quoteId       String?
  quote         Quote?        @relation(fields: [quoteId], references: [id])
  milestoneId   String?       @unique
  milestone     Milestone?    @relation(fields: [milestoneId], references: [id])
  contactId     String
  contact       Contact       @relation(fields: [contactId], references: [id])
  invoiceNumber String                                                              // human-readable, per company
  status        InvoiceStatus @default(DRAFT)
  subtotal      Decimal
  taxAmount     Decimal       @default(0)
  total         Decimal
  currency      String        @default("USD")
  issuedAt      DateTime      @default(now())
  dueDate       DateTime
  paidAt        DateTime?
  paymentRef    String?                                                             // Razorpay payment ID
  shareToken    String?       @unique
  notes         String?
  createdAt     DateTime      @default(now())
  updatedAt     DateTime      @updatedAt

  items InvoiceItem[]

  @@unique([companyId, invoiceNumber])
  @@index([companyId, status])
}

enum InvoiceStatus {
  DRAFT
  SENT
  VIEWED
  PARTIAL
  PAID
  OVERDUE
  CANCELLED
}

model InvoiceItem {
  id          String  @id @default(cuid())
  invoiceId   String
  invoice     Invoice @relation(fields: [invoiceId], references: [id], onDelete: Cascade)
  description String
  qty         Decimal
  unitPrice   Decimal
  total       Decimal
  order       Int
}

// ============ Projects ============

model Project {
  id            String        @id @default(cuid())
  companyId     String
  company       Company       @relation(fields: [companyId], references: [id])
  contactId     String
  contact       Contact       @relation(fields: [contactId], references: [id])
  quoteId       String?       @unique
  quote         Quote?        @relation(fields: [quoteId], references: [id])
  name          String
  description   String?
  status        ProjectStatus @default(ACTIVE)
  startDate     DateTime?
  deliveryDate  DateTime?
  createdAt     DateTime      @default(now())
  updatedAt     DateTime      @updatedAt

  members      ProjectMember[]
  milestones   Milestone[]
  credentials  ProjectCredential[]
  updates      ProjectUpdate[]
  files        ProjectFile[]
  tasks        ProjectTask[]

  @@index([companyId, status])
}

enum ProjectStatus {
  ACTIVE
  ON_HOLD
  COMPLETED
  CANCELLED
}

model ProjectMember {
  id          String   @id @default(cuid())
  projectId   String
  project     Project  @relation(fields: [projectId], references: [id], onDelete: Cascade)
  userId      String
  user        User     @relation(fields: [userId], references: [id])
  role        String?                                          // free-form: "Lead", "Developer", "Designer"
  addedAt     DateTime @default(now())

  @@unique([projectId, userId])
  @@index([userId])
}

model Milestone {
  id           String           @id @default(cuid())
  projectId    String
  project      Project          @relation(fields: [projectId], references: [id], onDelete: Cascade)
  title        String
  description  String?
  dueDate      DateTime?
  completedAt  DateTime?
  status       MilestoneStatus  @default(PENDING)
  order        Int

  invoice      Invoice?                                        // optional 1:1 — milestone may have an invoice
  tasks        ProjectTask[]

  @@index([projectId, order])
}

enum MilestoneStatus {
  PENDING
  IN_PROGRESS
  COMPLETED
  BLOCKED
}

model ProjectCredential {
  id                String   @id @default(cuid())
  projectId         String
  project           Project  @relation(fields: [projectId], references: [id], onDelete: Cascade)
  label             String                                           // "Production DB", "Hosting cPanel"
  type              String                                           // "login" | "api_key" | "ssh" | "database" | "other"
  encryptedValue    String                                           // AES-256-GCM ciphertext, base64
  encryptedIv       String                                           // IV, base64
  encryptedAuthTag  String                                           // GCM auth tag, base64
  keyVersion        Int      @default(1)                             // master key version for rotation
  notes             String?                                          // non-secret notes (e.g., URL, username if not in the secret)
  addedById         String
  addedBy           User     @relation("AddedCredentials", fields: [addedById], references: [id])
  createdAt         DateTime @default(now())
  updatedAt         DateTime @updatedAt

  accessLogs        CredentialAccessLog[]

  @@index([projectId])
}

model CredentialAccessLog {
  id            String            @id @default(cuid())
  credentialId  String
  credential    ProjectCredential @relation(fields: [credentialId], references: [id], onDelete: Cascade)
  userId        String
  user          User              @relation(fields: [userId], references: [id])
  accessedAt    DateTime          @default(now())
  ipAddress     String?
  userAgent     String?

  @@index([credentialId, accessedAt])
}

model ProjectUpdate {
  id              String   @id @default(cuid())
  projectId       String
  project         Project  @relation(fields: [projectId], references: [id], onDelete: Cascade)
  authorId        String
  author          User     @relation(fields: [authorId], references: [id])
  title           String
  body            String
  visibleToClient Boolean  @default(false)
  postedAt        DateTime @default(now())

  @@index([projectId, postedAt])
}

model ProjectFile {
  id              String   @id @default(cuid())
  projectId       String
  project         Project  @relation(fields: [projectId], references: [id], onDelete: Cascade)
  uploadedById    String
  uploadedBy      User     @relation("UploadedFiles", fields: [uploadedById], references: [id])
  name            String
  r2Key           String                                  // object key in Cloudflare R2
  size            Int
  mimeType        String
  visibleToClient Boolean  @default(false)
  uploadedAt      DateTime @default(now())

  @@index([projectId])
}

model ProjectTask {
  id           String     @id @default(cuid())
  projectId    String
  project      Project    @relation(fields: [projectId], references: [id], onDelete: Cascade)
  milestoneId  String?
  milestone    Milestone? @relation(fields: [milestoneId], references: [id])
  assigneeId   String?
  title        String
  description  String?
  status       TaskStatus @default(TODO)
  dueDate      DateTime?
  completedAt  DateTime?
  createdAt    DateTime   @default(now())
  updatedAt    DateTime   @updatedAt

  @@index([projectId, status])
}

enum TaskStatus {
  TODO
  IN_PROGRESS
  DONE
  BLOCKED
}

// ============ Activity log / analytics source ============

model Activity {
  id          String   @id @default(cuid())
  companyId   String
  company     Company  @relation(fields: [companyId], references: [id])
  userId      String
  user        User     @relation(fields: [userId], references: [id])
  entityType  String                       // "Lead", "Quote", "Invoice", "Project", ...
  entityId    String
  action      String                       // "created", "updated", "status_changed", "won", "lost", ...
  metadata    Json?                        // flexible payload (old/new values, etc.)
  createdAt   DateTime @default(now())

  @@index([companyId, createdAt])
  @@index([userId, createdAt])
  @@index([entityType, entityId])
}
```

---

## 6. Route Map

### 6.1 Marketing site (apex `yoursite.com`)

- `/` — landing
- `/pricing` — plans
- `/features`
- `/about`
- `/login` — generic login (after auth, redirects to user's subdomain)
- `/signup` — company signup (creates Company + subdomain + first CompanyAdmin user)

### 6.2 Super Admin (`admin.yoursite.com`)

- `/` — platform dashboard (companies count, MRR, churn)
- `/companies` — list, search, filter
- `/companies/[id]` — detail (users, subscription, activity)
- `/companies/[id]/suspend` — suspension flow
- `/subscriptions` — all active subscriptions
- `/plans` — plan CRUD
- `/admins` — manage other SuperAdmins
- `/settings`

### 6.3 Company app (`{subdomain}.yoursite.com`)

- `/` — dashboard (sales summary, project status, upcoming due dates)
- `/leads` — table + Kanban
- `/leads/[id]` — detail, activity, attach quotes
- `/contacts`
- `/contacts/[id]`
- `/quotes`
- `/quotes/new`
- `/quotes/[id]` — editor
- `/quotes/[id]/preview` — internal preview
- `/invoices`
- `/invoices/new`
- `/invoices/[id]`
- `/projects`
- `/projects/[id]` — overview tab
  - `/projects/[id]/milestones`
  - `/projects/[id]/tasks`
  - `/projects/[id]/credentials` — 2FA-gated
  - `/projects/[id]/files`
  - `/projects/[id]/updates`
  - `/projects/[id]/team`
- `/analytics`
  - `/analytics/leaderboard`
  - `/analytics/conversion`
  - `/analytics/revenue`
- `/settings`
  - `/settings/profile`
  - `/settings/security` — password, 2FA enrollment
  - `/settings/team` — invite users, assign roles (Admin only)
  - `/settings/billing` — subscription, invoices from platform (Admin only)
  - `/settings/company` — branding, business details (Admin only)

### 6.4 Client portal (same subdomain, scoped routes)

- `/client` — projects list (Client's own)
- `/client/projects/[id]` — milestones, client-visible updates and files
- `/client/invoices` — list
- `/client/invoices/[id]` — view + pay

### 6.5 Public (no auth)

- `/q/[shareToken]` — public quote view + accept/reject + download PDF
- `/i/[shareToken]` — public invoice view + pay

### 6.6 API / route handlers (under `/api`)

- `/api/auth/[...nextauth]` — Auth.js
- `/api/trpc/[trpc]` — tRPC (recommended) OR REST handlers per resource
- `/api/webhooks/razorpay` — subscription + payment events
- `/api/webhooks/stripe` — (optional)
- `/api/r2/upload-url` — signed upload URL for direct-to-R2 uploads
- `/api/pdf/quote/[id]` — render quote PDF on demand
- `/api/pdf/invoice/[id]`

---

## 7. Folder Structure

```
sales-saas/
├── app/
│   ├── (marketing)/                    # apex domain routes
│   │   ├── page.tsx                    # landing
│   │   ├── pricing/
│   │   ├── features/
│   │   ├── login/
│   │   └── signup/
│   ├── (admin)/                        # admin.* subdomain
│   │   ├── layout.tsx                  # SuperAdmin guard
│   │   ├── page.tsx
│   │   ├── companies/
│   │   ├── subscriptions/
│   │   ├── plans/
│   │   └── settings/
│   ├── (app)/                          # {company}.* subdomain
│   │   ├── layout.tsx                  # tenant context + auth guard
│   │   ├── page.tsx                    # dashboard
│   │   ├── leads/
│   │   ├── contacts/
│   │   ├── quotes/
│   │   ├── invoices/
│   │   ├── projects/
│   │   │   └── [id]/
│   │   │       ├── page.tsx
│   │   │       ├── milestones/
│   │   │       ├── tasks/
│   │   │       ├── credentials/        # 2FA-gated UI
│   │   │       ├── files/
│   │   │       ├── updates/
│   │   │       └── team/
│   │   ├── analytics/
│   │   ├── settings/
│   │   └── client/                     # Client-role-only sub-area
│   │       ├── layout.tsx              # Client guard
│   │       ├── projects/
│   │       └── invoices/
│   ├── q/[token]/                      # public quote page
│   ├── i/[token]/                      # public invoice page
│   └── api/
│       ├── auth/[...nextauth]/
│       ├── trpc/[trpc]/
│       ├── webhooks/
│       │   ├── razorpay/
│       │   └── stripe/
│       ├── r2/
│       │   └── upload-url/
│       └── pdf/
│           ├── quote/[id]/
│           └── invoice/[id]/
├── components/
│   ├── ui/                             # shadcn primitives (button, input, dialog, etc.)
│   ├── layout/                         # shells, nav, sidebar
│   ├── leads/
│   ├── quotes/
│   ├── invoices/
│   ├── projects/
│   ├── credentials/                    # reveal flow + 2FA prompt
│   ├── analytics/
│   └── pdf/                            # React-PDF templates
├── lib/
│   ├── auth.ts                         # NextAuth config + helpers
│   ├── db.ts                           # Prisma client (with tenant extension)
│   ├── tenant.ts                       # subdomain → companyId resolution
│   ├── permissions.ts                  # can() / requires() role checks
│   ├── crypto.ts                       # credential encryption (AES-256-GCM)
│   ├── totp.ts                         # 2FA enrollment + verify
│   ├── pdf/
│   │   ├── quote.tsx                   # React-PDF quote template
│   │   └── invoice.tsx
│   ├── email/
│   │   ├── resend.ts                   # client wrapper
│   │   └── templates/                  # email JSX templates
│   ├── storage/
│   │   └── r2.ts                       # signed URLs, list, delete
│   ├── payments/
│   │   ├── razorpay.ts
│   │   └── stripe.ts
│   ├── analytics/
│   │   ├── conversion.ts
│   │   ├── revenue.ts
│   │   └── leaderboard.ts
│   └── utils/
├── server/
│   ├── routers/                        # tRPC routers (one per domain)
│   │   ├── leads.ts
│   │   ├── quotes.ts
│   │   ├── invoices.ts
│   │   ├── projects.ts
│   │   ├── credentials.ts
│   │   └── admin.ts
│   ├── services/                       # business logic, called from routers
│   │   ├── leads.ts
│   │   ├── quotes.ts
│   │   ├── invoices.ts
│   │   ├── projects.ts
│   │   ├── credentials.ts              # all credential reads/writes go through here
│   │   └── analytics.ts
│   └── trpc.ts                         # tRPC init, context, protected procedure
├── middleware.ts                       # subdomain routing + auth
├── prisma/
│   ├── schema.prisma
│   ├── migrations/
│   └── seed.ts
├── public/
├── styles/
├── .env.example
├── next.config.js
├── tailwind.config.ts
├── tsconfig.json
└── package.json
```

---

## 7.5 Design System & UI Conventions

Locked in via shadcn/ui theme preset `b3S8pzE7F`. Installable in Phase 0 with either:

```bash
# pnpm
pnpm dlx shadcn@latest init --preset b3S8pzE7F --template next

# npm
npx shadcn@latest init --preset b3S8pzE7F --template next
```

### Visual direction

Modern-minimal aesthetic — clean, restrained, design-led (in the family of Linear, Attio, Vercel). Generous whitespace, subtle borders, no gratuitous shadows or gradients. Dark mode is the primary canvas; light mode is fully supported.

### Stack

| Concern | Choice |
|---|---|
| Component primitives | shadcn/ui (Radix under the hood) |
| Styling | Tailwind CSS |
| Heading font | Manrope (via `next/font/google`) |
| Body font | Manrope |
| Icons | Lucide React (ships with shadcn; used throughout the app) |
| Theme toggle | `next-themes` (`attribute="class"`, system default + user override) |
| Radius | 0.625rem (`--radius`, medium) |
| Color model | OKLCH (perceptually uniform, plays well with modern displays) |

> Icon library: Lucide everywhere, including for app-level icons (sidebar nav, action buttons, status indicators). No mixing — keeps the visual weight and stroke style consistent across shadcn primitives and custom UI.

### Color tokens

Drop the following into `app/globals.css` under the existing Tailwind directives. Light = neutral grays on white. Dark = neutral grays on near-black. Chart palette = a single hue (lime/yellow-green) at five lightness steps, so multi-series charts read coherently.

```css
:root {
  --background: oklch(1 0 0);
  --foreground: oklch(0.145 0 0);
  --card: oklch(1 0 0);
  --card-foreground: oklch(0.145 0 0);
  --popover: oklch(1 0 0);
  --popover-foreground: oklch(0.145 0 0);
  --primary: oklch(0.205 0 0);
  --primary-foreground: oklch(0.985 0 0);
  --secondary: oklch(0.97 0 0);
  --secondary-foreground: oklch(0.205 0 0);
  --muted: oklch(0.97 0 0);
  --muted-foreground: oklch(0.556 0 0);
  --accent: oklch(0.97 0 0);
  --accent-foreground: oklch(0.205 0 0);
  --destructive: oklch(0.577 0.245 27.325);
  --border: oklch(0.922 0 0);
  --input: oklch(0.922 0 0);
  --ring: oklch(0.708 0 0);
  --chart-1: oklch(0.897 0.196 126.665);
  --chart-2: oklch(0.768 0.233 130.85);
  --chart-3: oklch(0.648 0.2 131.684);
  --chart-4: oklch(0.532 0.157 131.589);
  --chart-5: oklch(0.453 0.124 130.933);
  --radius: 0.625rem;
  --sidebar: oklch(0.985 0 0);
  --sidebar-foreground: oklch(0.145 0 0);
  --sidebar-primary: oklch(0.205 0 0);
  --sidebar-primary-foreground: oklch(0.985 0 0);
  --sidebar-accent: oklch(0.97 0 0);
  --sidebar-accent-foreground: oklch(0.205 0 0);
  --sidebar-border: oklch(0.922 0 0);
  --sidebar-ring: oklch(0.708 0 0);
}

.dark {
  --background: oklch(0.145 0 0);
  --foreground: oklch(0.985 0 0);
  --card: oklch(0.205 0 0);
  --card-foreground: oklch(0.985 0 0);
  --popover: oklch(0.205 0 0);
  --popover-foreground: oklch(0.985 0 0);
  --primary: oklch(0.922 0 0);
  --primary-foreground: oklch(0.205 0 0);
  --secondary: oklch(0.269 0 0);
  --secondary-foreground: oklch(0.985 0 0);
  --muted: oklch(0.269 0 0);
  --muted-foreground: oklch(0.708 0 0);
  --accent: oklch(0.269 0 0);
  --accent-foreground: oklch(0.985 0 0);
  --destructive: oklch(0.704 0.191 22.216);
  --border: oklch(1 0 0 / 10%);
  --input: oklch(1 0 0 / 15%);
  --ring: oklch(0.556 0 0);
  --chart-1: oklch(0.897 0.196 126.665);
  --chart-2: oklch(0.768 0.233 130.85);
  --chart-3: oklch(0.648 0.2 131.684);
  --chart-4: oklch(0.532 0.157 131.589);
  --chart-5: oklch(0.453 0.124 130.933);
  --sidebar: oklch(0.205 0 0);
  --sidebar-foreground: oklch(0.985 0 0);
  --sidebar-primary: oklch(0.488 0.243 264.376);
  --sidebar-primary-foreground: oklch(0.985 0 0);
  --sidebar-accent: oklch(0.269 0 0);
  --sidebar-accent-foreground: oklch(0.985 0 0);
  --sidebar-border: oklch(1 0 0 / 10%);
  --sidebar-ring: oklch(0.556 0 0);
}
```

### Theming behavior

- Default to **system preference** (matches OS dark/light); user can override in `/settings/profile`.
- Persisted per-User (not per-Company) so a user's preference travels with them across the tenant they're logged into.
- Use `next-themes` with `attribute="class"` and a small inline script in the document head to avoid flash of incorrect theme on initial render.

### Component conventions

- **Cards**: subtle `--border`, no drop shadows. Background uses `--card`. Generous internal padding (typically `p-6`).
- **Buttons**: `default` (filled) for primary actions, `outline` for secondary, `ghost` for tertiary, `destructive` for delete confirmations. Avoid using the lime accent on primary buttons — keep primary buttons neutral (`--primary`).
- **Forms**: labels above inputs, never floating. Inline validation messages in `--destructive`. Use `react-hook-form` + `zod` for everything.
- **Tables**: header row uses `--muted`; zebra stripes off by default. For dense data, prefer `<DataTable>` (shadcn block) over hand-rolled `<table>`.
- **Charts**: always pull series colors from `--chart-1` through `--chart-5` in order — never hardcode. Use Recharts (works natively with shadcn `<ChartContainer>`).
- **Lime accent**: reserved for chart fills, positive deltas in analytics ("+12% MoM"), and explicit success states (paid invoices, won leads). Don't use it for navigation, CTAs, or decoration — it loses its meaning if it appears everywhere.
- **Spacing scale**: stick to Tailwind defaults (`4 / 6 / 8 / 12 / 16` for most spacing). No arbitrary values unless absolutely necessary.
- **Typography hierarchy**: Manrope across the board, with weight (not size alone) doing the lifting — `font-semibold` for headings, `font-medium` for labels, `font-normal` for body.

### Layout primitives

- **App shell**: collapsible left sidebar (using shadcn `sidebar` block) + top header bar + main content area. Sidebar uses `--sidebar*` token group.
- **Marketing shell**: full-bleed sections, centered max-width content (`max-w-6xl`), top navbar with login/signup CTAs.
- **Admin shell**: visually distinct from the company app — slightly tighter density, different sidebar accent — so a SuperAdmin always knows which surface they're operating on.
- **Client portal**: same shell as company app but with the sidebar restricted to client-allowed routes only. Same theme, no separate design language.

---

## 8. Environment Variables

```bash
# ===== Database (Supabase) =====
DATABASE_URL="postgresql://..."
DIRECT_URL="postgresql://..."           # Supabase direct connection, for migrations

# ===== App domain =====
NEXT_PUBLIC_ROOT_DOMAIN="yoursite.com"
NEXT_PUBLIC_ADMIN_SUBDOMAIN="admin"

# ===== Auth =====
NEXTAUTH_SECRET=""                      # openssl rand -base64 32
NEXTAUTH_URL="https://app.yoursite.com"
AUTH_GOOGLE_ID=""                       # optional
AUTH_GOOGLE_SECRET=""                   # optional

# ===== Credential encryption =====
CREDENTIAL_MASTER_KEY=""                # 32-byte hex string (64 chars)
CREDENTIAL_KEY_VERSION="1"

# ===== 2FA =====
TOTP_ISSUER="YourSite"

# ===== Payments — Stripe (primary, USD + global) =====
STRIPE_SECRET_KEY=""
STRIPE_PUBLISHABLE_KEY=""
STRIPE_WEBHOOK_SECRET=""

# ===== Payments — Razorpay (India, INR) =====
RAZORPAY_KEY_ID=""
RAZORPAY_KEY_SECRET=""
RAZORPAY_WEBHOOK_SECRET=""

# ===== Email — Resend =====
RESEND_API_KEY=""
EMAIL_FROM="noreply@yoursite.com"

# ===== File storage — Cloudflare R2 =====
R2_ACCOUNT_ID=""
R2_ACCESS_KEY_ID=""
R2_SECRET_ACCESS_KEY=""
R2_BUCKET="sales-saas-uploads"
R2_PUBLIC_URL=""                        # custom domain if configured, else R2 endpoint

# ===== Misc =====
NODE_ENV="development"
SENTRY_DSN=""                           # optional, for error monitoring
```

---

## 9. Security Notes

### 9.1 Tenant isolation

- All tenant-scoped models require `companyId`.
- A Prisma extension wraps all `findMany` / `findFirst` / `update` / `delete` calls and auto-injects `where: { companyId }` from request context.
- The extension throws if a tenant-scoped query is attempted without a resolved tenant (caught only when explicitly running in a SuperAdmin context).
- This is the single critical control. It must be tested with multi-tenant test fixtures: create two Companies, log in as Company A, attempt to read Company B's IDs — should always 404.

### 9.2 Credential encryption

- Algorithm: **AES-256-GCM**.
- Master key (`CREDENTIAL_MASTER_KEY`) loaded from env at boot. 32 bytes (64 hex chars). Never logged, never exposed in errors.
- Per-credential IV generated randomly (12 bytes).
- Auth tag stored alongside ciphertext.
- `keyVersion` column allows key rotation: new credentials encrypted with v2, old ones decrypted with v1 until re-encrypted.
- Production: load master key from a secrets manager (Vercel env, AWS Secrets Manager) rather than committed .env.
- All credential reads go through `lib/server/services/credentials.ts` — single choke point. If credential storage is ever migrated to an external vault (HashiCorp, Doppler), only this file changes.

### 9.3 2FA-gated credential reveal

- User must enrol TOTP in `/settings/security` before they can be assigned to projects that require credential access (or before credentials can be viewed).
- Reveal flow:
  1. User clicks "Reveal" on a credential.
  2. UI prompts for 6-digit TOTP code (or PIN, but TOTP is the v1 standard).
  3. Server verifies TOTP, then:
     - Decrypts credential.
     - Writes `CredentialAccessLog` row.
     - Issues a session-scoped `credentialAccessGrant` valid for 10 minutes.
  4. Subsequent reveals within 10 min skip the prompt.
- The decrypted value is returned only to the requesting user, never cached, never logged, never included in any list endpoint.
- UI auto-masks the value after 30 seconds of being visible.

### 9.4 General hardening

- CSP headers via Next.js middleware (no inline scripts where avoidable).
- Rate limiting on auth endpoints (Upstash Redis, or Vercel-native).
- Webhook signature verification on Razorpay and Stripe webhooks.
- Audit log: write to `Activity` on all create/update/delete of important entities.
- Database row-level security in Supabase as a defense-in-depth layer (optional v1, recommended later).
- HTTPS-only cookies, `SameSite=Lax`, scoped to `.yoursite.com`.
- Password requirements: min 10 chars, validated server-side. Hashed with `bcrypt` (cost 12) or `argon2`.

### 9.5 Currency, tax, and numbering

- **Currencies.** Each Company has a `defaultCurrency` (USD by default). Each Quote and Invoice carries its own `currency` column, locked at creation — so a USD invoice stays USD even if the Company later switches default. v1 supported currencies: USD, INR, EUR, GBP, AUD, CAD, SGD (any ISO 4217 code can be added). All monetary values stored as `Decimal`, never `Float`.
- **Tax.** Generic, per-line. Each QuoteItem and InvoiceItem can carry a `taxRate` (%) and `taxAmount`. The Quote/Invoice carries a `subtotal`, `taxAmount`, and `total`. No hard-coded GST or sales-tax logic — Companies set rates per line as appropriate for their jurisdiction. Indian Companies set `gstin` on their Company profile; it's rendered on quote/invoice PDFs and web views.
- **Numbering.** Per-Company sequential, 4-digit zero-padded, with a per-resource prefix: `Q-0001` for quotes, `INV-0001` for invoices, `CT-0001` reserved for contracts (when added later). Prefix and padding configurable per Company in `/settings/company`. Numbers issued atomically via a per-Company-per-resource counter to prevent collisions under concurrent writes.

---

## 10. Phased Build Plan

### Phase 0 — Foundation (≈ 1 week)
- Next.js 15 app, TypeScript, Tailwind, shadcn/ui.
- Supabase Postgres, Prisma schema, first migration.
- NextAuth with credentials + Google.
- Subdomain middleware: tenant resolution, reserved subdomains, redirects.
- Tenant-scoping Prisma extension + tests.
- Base layout shells for marketing, admin, app, client.

### Phase 1 — Super Admin + Subscriptions (≈ 1 week)
- Admin dashboard at `admin.yoursite.com`.
- Company onboarding: signup → create Company + first CompanyAdmin + assigned subdomain + 14-day free trial (no credit card required at signup).
- Plan CRUD. Launch plan: **$29/month base** (includes 5 seats) + **$3/seat/month** over 5, USD.
- Stripe subscription integration (primary): customer create, subscription with trial, two subscription items (base + per-seat) with quantity updates on user invite/remove, webhooks for `customer.subscription.*`, `invoice.*`, `trial_will_end`.
- Razorpay subscription integration (Indian companies). Can ship in Phase 1.5 if needed to hit launch.
- Subscription gating middleware: block app access if `SUSPENDED`, `EXPIRED`, or trial ended without a payment method. Grace-period UI surfaced to CompanyAdmin only.

### Phase 2 — Users + CRM (≈ 1.5 weeks)
- Team management: invite by email, assign roles (CompanyAdmin only).
- Leads: CRUD, Kanban board, table view, filters, assign to SalesRep.
- Contacts: CRUD, link to leads.
- Activity log writes wired in.

### Phase 3 — Quotes + Invoices (≈ 2 weeks)
- Quote builder: line items, taxes, totals, validity, terms.
- React-PDF templates for quote and invoice.
- Public share token routes (`/q/[token]`, `/i/[token]`).
- Quote accept → create Invoice (and optionally Project).
- Invoice → Razorpay payment link / order.
- Email sending via Resend (quote sent, invoice issued, payment received).

### Phase 4 — Projects + Client Portal (≈ 2 weeks)
- Project creation (manual or from accepted Quote).
- Milestones, tasks (with optional Milestone link), files (R2 uploads via signed URLs).
- Project Updates with `visibleToClient` flag.
- 2FA enrolment in `/settings/security`.
- Credential management: add, list, reveal (with 2FA gate), access log UI.
- Client login + scoped client routes.
- Milestone → Invoice creation (optional link).

### Phase 5 — Analytics + Leaderboard (≈ 1 week)
- Conversion funnel: leads created → contacted → qualified → won, with stage-to-stage rates and period-over-period delta.
- Revenue trends: MoM, QoQ, YoY, with % up/down indicators.
- Leaderboard: per-SalesRep leads, conversions, revenue closed, ranked.
- Per-rep personal analytics on their own dashboard.

### Phase 6 — Polish + launch prep (≈ 1 week)
- Email templates polish.
- Onboarding tour / empty states.
- Pricing page wired to live Plans.
- Documentation / help center skeleton.
- Error monitoring (Sentry), basic analytics (PostHog or similar).
- Backups verified.

**Total estimate: ~9–10 weeks for a focused build.**

---

## 11. Out of Scope (v1) — explicit non-goals

These are deliberately deferred:

- Mobile native apps (web is responsive; mobile-first design but not native).
- AI lead scoring / AI-drafted quotes (great Phase 7 candidates).
- Custom domains for client portal (`portal.acme.com` → company's `acme.yoursite.com`).
- Email parsing for inbound lead capture.
- Public API for paying companies.
- E-signature on quotes (DocSeal or similar).
- Granular per-field permissions (we have role-level, not field-level).
- Vault-based credential storage (column encryption in v1, vault later).
- Time tracking, expenses, payroll — out of scope.

---

## 12. Resolved Decisions Log

1. **Customer base & currency.** Companies subscribing to the platform are primarily US-based, with global and Indian customers also. Primary subscription billing in **USD via Stripe**; Razorpay supported for Indian companies in INR. App-level invoicing supports multi-currency per Company (see Section 9.5).
2. **Tax handling.** Generic per-line tax (rate + amount). No hard-coded GST logic. Indian companies set `gstin` on their Company profile for rendering on PDFs and invoice web views.
3. **Numbering.** Per-Company sequential, 4-digit zero-padded, prefix per resource: `Q-0001` quotes, `INV-0001` invoices, `CT-0001` contracts (reserved). Configurable per Company.
4. **Free trial.** 14 days. No credit card required at signup. Trial ends → user must add a payment method to keep app access. CompanyAdmin gets in-app warnings starting 3 days before trial end.
5. **Launch pricing.** Single plan at launch: **$29/month base** (covers up to 5 seats) + **$3/seat/month** for each additional seat. Yearly pricing TBD. Expanding to Starter/Growth/Pro tiers deferred — the `Plan` model accommodates it without schema change.
6. **Email-from domain.** Configured via Resend on `yoursite.com` with SPF / DKIM / DMARC. Outbound from `noreply@yoursite.com`; per-Company sub-addresses or custom from-domains can be added later.

---

*End of spec. Next: pick a design theme (color system, typography, component vibe), then move into Claude Code for Phase 0.*
