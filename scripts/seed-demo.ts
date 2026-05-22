// Demo data seeder. Wipes any prior `demo` tenant, then creates a fresh
// workspace populated with representative data across every phase:
//
//   - 1 Company (subdomain "demo") with active subscription
//   - 5 users covering every role (COMPANY_ADMIN / MANAGER / SALES_REP /
//     TEAM_MEMBER / CLIENT)
//   - 4 contacts (one linked to the CLIENT user for the portal)
//   - 8 leads spanning every LeadStatus
//   - 3 quotes: 1 DRAFT, 1 SENT (with shareToken), 1 ACCEPTED (with linked
//     Invoice marked PAID)
//   - 1 standalone Invoice (SENT, due in 14d)
//   - 1 Project linked to the accepted quote with 3 milestones, 5 tasks,
//     1 update visible to client, 1 encrypted credential
//
// Idempotent. Safe to run repeatedly — the previous demo tenant is wiped
// before the new one is created.
//
//   pnpm seed:demo

import {
  InvoiceStatus,
  LeadStatus,
  MilestoneStatus,
  PrismaClient,
  ProjectStatus,
  QuoteStatus,
  Role,
  SubscriptionStatus,
  TaskStatus,
} from "@prisma/client";
import bcrypt from "bcryptjs";
import { createCipheriv, randomBytes } from "node:crypto";

const prisma = new PrismaClient();

const SUBDOMAIN = "demo";
const PASSWORD = "DemoPassword123!";

// --- Inline AES-256-GCM (mirrors lib/crypto.ts so we don't drag in
//     `server-only` from this plain-Node script).
function encrypt(plaintext: string): {
  value: string;
  iv: string;
  authTag: string;
  keyVersion: number;
} {
  const hex = process.env.CREDENTIAL_MASTER_KEY;
  if (!hex || hex.length !== 64) {
    throw new Error("CREDENTIAL_MASTER_KEY must be 64 hex chars");
  }
  const key = Buffer.from(hex, "hex");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return {
    value: encrypted.toString("base64"),
    iv: iv.toString("base64"),
    authTag: authTag.toString("base64"),
    keyVersion: parseInt(process.env.CREDENTIAL_KEY_VERSION ?? "1", 10) || 1,
  };
}

function shareToken(): string {
  return randomBytes(24).toString("base64url");
}

function daysFromNow(n: number): Date {
  return new Date(Date.now() + n * 24 * 60 * 60 * 1000);
}

async function wipeExisting(): Promise<void> {
  const company = await prisma.company.findUnique({
    where: { subdomain: SUBDOMAIN },
    select: { id: true },
  });
  if (!company) return;
  const companyId = company.id;

  console.error(`Wiping existing demo tenant ${companyId}…`);

  await prisma.$transaction(async (tx) => {
    await tx.activity.deleteMany({ where: { companyId } });
    await tx.invoice.deleteMany({ where: { companyId } });
    await tx.quote.deleteMany({ where: { companyId } });

    // Projects cascade to milestones, tasks, files, updates, members,
    // credentials (and via credentials, access logs).
    await tx.project.deleteMany({ where: { companyId } });

    await tx.lead.deleteMany({ where: { companyId } });
    await tx.contact.deleteMany({ where: { companyId } });
    await tx.invitation.deleteMany({ where: { companyId } });
    await tx.subscription.deleteMany({ where: { companyId } });
    await tx.companySequence.deleteMany({ where: { companyId } });

    const users = await tx.user.findMany({
      where: { companyId },
      select: { id: true },
    });
    const userIds = users.map((u) => u.id);
    if (userIds.length > 0) {
      await tx.session.deleteMany({ where: { userId: { in: userIds } } });
      await tx.account.deleteMany({ where: { userId: { in: userIds } } });
      await tx.user.deleteMany({ where: { id: { in: userIds } } });
    }
    await tx.company.delete({ where: { id: companyId } });
  });
}

async function main(): Promise<void> {
  await wipeExisting();

  // --- Plan ----------------------------------------------------------------

  const plan = await prisma.plan.findFirst({
    where: { isActive: true },
    orderBy: { createdAt: "asc" },
  });
  if (!plan) {
    throw new Error("No active Plan in the DB. Run `pnpm db:seed` first.");
  }

  // --- Company + Subscription ---------------------------------------------

  const company = await prisma.company.create({
    data: {
      subdomain: SUBDOMAIN,
      name: "Acme Demo Co.",
      defaultCurrency: "USD",
      country: "US",
    },
  });

  const trialEndsAt = daysFromNow(14);
  await prisma.subscription.create({
    data: {
      companyId: company.id,
      planId: plan.id,
      status: SubscriptionStatus.TRIALING,
      seatCount: 5,
      currency: plan.currency,
      trialEndsAt,
      currentPeriodStart: new Date(),
      currentPeriodEnd: trialEndsAt,
    },
  });

  await prisma.companySequence.createMany({
    data: [
      { companyId: company.id, resource: "Q", prefix: "Q-", nextValue: 1, padding: 4, updatedAt: new Date() },
      { companyId: company.id, resource: "INV", prefix: "INV-", nextValue: 1, padding: 4, updatedAt: new Date() },
    ],
  });

  // --- Users --------------------------------------------------------------

  const pw = await bcrypt.hash(PASSWORD, 12);
  const [admin, manager, rep, teamMember, clientUser] = await Promise.all([
    prisma.user.create({
      data: {
        email: "demo-admin@craxinno.com",
        name: "Demo Admin",
        passwordHash: pw,
        roles: [Role.COMPANY_ADMIN],
        companyId: company.id,
      },
    }),
    prisma.user.create({
      data: {
        email: "demo-manager@craxinno.com",
        name: "Maya Manager",
        passwordHash: pw,
        roles: [Role.MANAGER],
        companyId: company.id,
      },
    }),
    prisma.user.create({
      data: {
        email: "demo-rep@craxinno.com",
        name: "Riley Rep",
        passwordHash: pw,
        roles: [Role.SALES_REP],
        companyId: company.id,
      },
    }),
    prisma.user.create({
      data: {
        email: "demo-team@craxinno.com",
        name: "Taylor Teammate",
        passwordHash: pw,
        roles: [Role.TEAM_MEMBER],
        companyId: company.id,
      },
    }),
    prisma.user.create({
      data: {
        email: "demo-client@craxinno.com",
        name: "Casey Client",
        passwordHash: pw,
        roles: [Role.CLIENT],
        companyId: company.id,
      },
    }),
  ]);

  // --- Contacts -----------------------------------------------------------

  const bigCo = await prisma.contact.create({
    data: {
      companyId: company.id,
      name: "Jane Buyer",
      email: "jane@bigco.test",
      phone: "+1 415 555 0144",
      organization: "BigCo Industries",
      notes: "Key contact for the BigCo engagement. Prefers email.",
    },
  });
  const startupCo = await prisma.contact.create({
    data: {
      companyId: company.id,
      name: "Alex Founder",
      email: "alex@startup.test",
      phone: "+1 415 555 0188",
      organization: "Startup Co.",
    },
  });
  const lostCo = await prisma.contact.create({
    data: {
      companyId: company.id,
      name: "Pat Maybe",
      email: "pat@maybe.test",
      organization: "MaybeWorks",
    },
  });
  // Contact linked to the CLIENT user — required for the client portal to
  // resolve their projects + invoices.
  const clientContact = await prisma.contact.create({
    data: {
      companyId: company.id,
      name: "Casey Client",
      email: "demo-client@craxinno.com",
      organization: "ClientCorp",
      clientUserId: clientUser.id,
    },
  });

  // --- Leads in every stage ----------------------------------------------

  type LeadSpec = {
    contactId: string;
    status: LeadStatus;
    value: string;
    source: string;
    assignedToId: string;
    notes?: string;
    closedAt?: Date;
  };

  const leadSpecs: LeadSpec[] = [
    { contactId: bigCo.id, status: LeadStatus.NEW, value: "5000", source: "referral", assignedToId: rep.id },
    { contactId: startupCo.id, status: LeadStatus.CONTACTED, value: "12000", source: "website", assignedToId: rep.id },
    { contactId: bigCo.id, status: LeadStatus.QUALIFIED, value: "8000", source: "outbound", assignedToId: rep.id },
    { contactId: startupCo.id, status: LeadStatus.PROPOSAL, value: "20000", source: "conference", assignedToId: rep.id },
    { contactId: bigCo.id, status: LeadStatus.NEGOTIATION, value: "15000", source: "referral", assignedToId: manager.id },
    { contactId: clientContact.id, status: LeadStatus.WON, value: "3100", source: "inbound", assignedToId: rep.id, closedAt: daysFromNow(-3) },
    { contactId: lostCo.id, status: LeadStatus.LOST, value: "6000", source: "cold-call", assignedToId: rep.id, closedAt: daysFromNow(-7), notes: "Went with a cheaper competitor." },
    { contactId: bigCo.id, status: LeadStatus.NEW, value: "4500", source: "referral", assignedToId: rep.id },
  ];

  for (const spec of leadSpecs) {
    await prisma.lead.create({
      data: {
        companyId: company.id,
        contactId: spec.contactId,
        status: spec.status,
        value: spec.value,
        source: spec.source,
        assignedToId: spec.assignedToId,
        notes: spec.notes,
        closedAt: spec.closedAt,
      },
    });
  }

  // The "won" lead — fetch it back so we can link it to the accepted quote.
  const wonLead = await prisma.lead.findFirst({
    where: { companyId: company.id, status: LeadStatus.WON },
  });

  // --- Quotes -------------------------------------------------------------

  // DRAFT quote
  await prisma.quote.create({
    data: {
      companyId: company.id,
      contactId: startupCo.id,
      authorId: rep.id,
      quoteNumber: "Q-0001",
      status: QuoteStatus.DRAFT,
      subtotal: "5000",
      taxAmount: "0",
      total: "5000",
      currency: "USD",
      validUntil: daysFromNow(30),
      notes: "Initial scoping for Startup Co. integration project.",
      items: {
        create: [
          { description: "Discovery workshop", qty: "2", unitPrice: "1000", taxRate: "0", taxAmount: "0", total: "2000", order: 0 },
          { description: "Technical assessment", qty: "1", unitPrice: "3000", taxRate: "0", taxAmount: "0", total: "3000", order: 1 },
        ],
      },
    },
  });

  // SENT quote (recipient can open the public link)
  const sentToken = shareToken();
  await prisma.quote.create({
    data: {
      companyId: company.id,
      contactId: bigCo.id,
      authorId: rep.id,
      quoteNumber: "Q-0002",
      status: QuoteStatus.SENT,
      subtotal: "12000",
      taxAmount: "1080",
      total: "13080",
      currency: "USD",
      validUntil: daysFromNow(21),
      shareToken: sentToken,
      notes: "Phase 1 implementation for BigCo. Net-15 terms.",
      termsText: "Payment net 15 from invoice date.",
      items: {
        create: [
          { description: "Architecture review", qty: "1", unitPrice: "4000", taxRate: "9", taxAmount: "360", total: "4360", order: 0 },
          { description: "Implementation sprint (2 weeks)", qty: "2", unitPrice: "4000", taxRate: "9", taxAmount: "720", total: "8720", order: 1 },
        ],
      },
    },
  });

  // ACCEPTED quote — paired with an Invoice below
  const acceptedToken = shareToken();
  const acceptedQuote = await prisma.quote.create({
    data: {
      companyId: company.id,
      contactId: clientContact.id,
      leadId: wonLead?.id,
      authorId: rep.id,
      quoteNumber: "Q-0003",
      status: QuoteStatus.ACCEPTED,
      subtotal: "3000",
      taxAmount: "100",
      total: "3100",
      currency: "USD",
      acceptedAt: daysFromNow(-3),
      shareToken: acceptedToken,
      notes: "Strategy workshop + initial build for Casey.",
      items: {
        create: [
          { description: "Strategy workshop", qty: "2", unitPrice: "500", taxRate: "10", taxAmount: "100", total: "1100", order: 0 },
          { description: "Initial implementation", qty: "1", unitPrice: "2000", taxRate: "0", taxAmount: "0", total: "2000", order: 1 },
        ],
      },
    },
  });

  await prisma.companySequence.update({
    where: { companyId_resource: { companyId: company.id, resource: "Q" } },
    data: { nextValue: 4 },
  });

  // --- Invoices -----------------------------------------------------------

  // Invoice from the accepted quote — PAID
  const paidInvoiceToken = shareToken();
  await prisma.invoice.create({
    data: {
      companyId: company.id,
      contactId: clientContact.id,
      quoteId: acceptedQuote.id,
      invoiceNumber: "INV-0001",
      status: InvoiceStatus.PAID,
      subtotal: "3000",
      taxAmount: "100",
      total: "3100",
      currency: "USD",
      issuedAt: daysFromNow(-3),
      dueDate: daysFromNow(11),
      paidAt: daysFromNow(-1),
      paymentRef: "stripe:cs_test_demo_seed",
      shareToken: paidInvoiceToken,
      items: {
        create: [
          { description: "Strategy workshop", qty: "2", unitPrice: "500", taxRate: "10", taxAmount: "100", total: "1100", order: 0 },
          { description: "Initial implementation", qty: "1", unitPrice: "2000", taxRate: "0", taxAmount: "0", total: "2000", order: 1 },
        ],
      },
    },
  });

  // Standalone SENT invoice — exercises the "no-quote" path
  const sentInvoiceToken = shareToken();
  await prisma.invoice.create({
    data: {
      companyId: company.id,
      contactId: bigCo.id,
      invoiceNumber: "INV-0002",
      status: InvoiceStatus.SENT,
      subtotal: "2500",
      taxAmount: "225",
      total: "2725",
      currency: "USD",
      issuedAt: daysFromNow(-1),
      dueDate: daysFromNow(13),
      shareToken: sentInvoiceToken,
      notes: "Monthly retainer.",
      items: {
        create: [
          { description: "Retainer — May", qty: "1", unitPrice: "2500", taxRate: "9", taxAmount: "225", total: "2725", order: 0 },
        ],
      },
    },
  });

  await prisma.companySequence.update({
    where: { companyId_resource: { companyId: company.id, resource: "INV" } },
    data: { nextValue: 3 },
  });

  // --- Project (from accepted quote) --------------------------------------

  const project = await prisma.project.create({
    data: {
      companyId: company.id,
      contactId: clientContact.id,
      quoteId: acceptedQuote.id,
      name: "ClientCorp — Initial implementation",
      description: "Strategy workshop + initial build deliverables.",
      status: ProjectStatus.ACTIVE,
      startDate: daysFromNow(-2),
      deliveryDate: daysFromNow(28),
      members: {
        create: [
          { userId: admin.id, role: "Lead" },
          { userId: teamMember.id, role: "Implementation" },
        ],
      },
    },
  });

  // Milestones
  const m1 = await prisma.milestone.create({
    data: {
      projectId: project.id,
      title: "Discovery + workshop",
      description: "Two-day workshop with the client team.",
      status: MilestoneStatus.COMPLETED,
      dueDate: daysFromNow(-1),
      completedAt: daysFromNow(-1),
      order: 0,
    },
  });
  const m2 = await prisma.milestone.create({
    data: {
      projectId: project.id,
      title: "Implementation",
      description: "Build the v1 integration.",
      status: MilestoneStatus.IN_PROGRESS,
      dueDate: daysFromNow(14),
      order: 1,
    },
  });
  await prisma.milestone.create({
    data: {
      projectId: project.id,
      title: "Handoff + documentation",
      status: MilestoneStatus.PENDING,
      dueDate: daysFromNow(28),
      order: 2,
    },
  });

  // Tasks
  await prisma.projectTask.createMany({
    data: [
      { projectId: project.id, milestoneId: m1.id, title: "Schedule kickoff", status: TaskStatus.DONE, completedAt: daysFromNow(-2), assigneeId: admin.id },
      { projectId: project.id, milestoneId: m1.id, title: "Workshop dry run", status: TaskStatus.DONE, completedAt: daysFromNow(-1), assigneeId: teamMember.id },
      { projectId: project.id, milestoneId: m2.id, title: "Spike on API integration", status: TaskStatus.IN_PROGRESS, assigneeId: teamMember.id, dueDate: daysFromNow(3) },
      { projectId: project.id, milestoneId: m2.id, title: "Write tests for happy path", status: TaskStatus.TODO, assigneeId: teamMember.id, dueDate: daysFromNow(7) },
      { projectId: project.id, milestoneId: m2.id, title: "Deploy to staging", status: TaskStatus.TODO, assigneeId: admin.id, dueDate: daysFromNow(10) },
    ],
  });

  // Project Update (client-visible)
  await prisma.projectUpdate.create({
    data: {
      projectId: project.id,
      authorId: admin.id,
      title: "Workshop complete — moving to implementation",
      body: "Hi Casey,\n\nGreat workshop yesterday. We're now starting the integration build and will share a staging URL next week.",
      visibleToClient: true,
    },
  });

  // Encrypted credential
  const cipher = encrypt("sk_test_DEMO_NOT_REAL_SECRET_12345");
  await prisma.projectCredential.create({
    data: {
      projectId: project.id,
      label: "Sandbox API key",
      type: "api_key",
      encryptedValue: cipher.value,
      encryptedIv: cipher.iv,
      encryptedAuthTag: cipher.authTag,
      keyVersion: cipher.keyVersion,
      notes: "Use for staging only. Rotated monthly.",
      addedById: admin.id,
    },
  });

  // --- Done — print summary ----------------------------------------------

  const root = process.env.NEXT_PUBLIC_ROOT_DOMAIN ?? "localhost";
  const isLocal = process.env.NODE_ENV !== "production";
  const port = isLocal ? ":3000" : "";
  const proto = isLocal ? "http" : "https";
  const tenantBase = `${proto}://${SUBDOMAIN}.${root}${port}`;
  const apexBase = `${proto}://${root}${port}`;

  console.error(`
✅ Demo tenant ready.

Tenant URL:   ${tenantBase}/
Admin host:   ${proto}://admin.${root}${port}/
Apex:         ${apexBase}/

Users (password for all: ${PASSWORD}):
  demo-admin@craxinno.com     COMPANY_ADMIN — lands on ${tenantBase}/
  demo-manager@craxinno.com   MANAGER       — full visibility, no billing
  demo-rep@craxinno.com       SALES_REP     — only own-assigned leads
  demo-team@craxinno.com      TEAM_MEMBER   — only assigned project
  demo-client@craxinno.com    CLIENT        — client portal at ${tenantBase}/client

Seeded data:
  · 4 contacts (1 linked to the client user)
  · 8 leads across every pipeline stage
  · 3 quotes: Q-0001 DRAFT, Q-0002 SENT, Q-0003 ACCEPTED
  · 2 invoices: INV-0001 PAID, INV-0002 SENT
  · 1 project with 3 milestones, 5 tasks, 1 client-visible update,
    1 encrypted credential (sandbox API key)

Public share links you can open without logging in:
  Quote (SENT, accept/decline buttons live):
    ${apexBase}/q/${sentToken}
  Invoice (PAID, view-only):
    ${apexBase}/i/${paidInvoiceToken}
  Invoice (SENT, pay button live):
    ${apexBase}/i/${sentInvoiceToken}

Suggested tour:
  1. Visit ${apexBase}/pricing — live Plan rendering
  2. ${apexBase}/help — help center
  3. ${apexBase}/login → sign in as demo-admin@craxinno.com
  4. /leads → kanban view, drag a card across stages
  5. /quotes/Q-0001 → builder live total preview
  6. Open the Q-0002 share link in incognito → Accept it
  7. /projects → click into ClientCorp implementation
  8. /projects/<id>/credentials → enroll 2FA at /settings/security first
  9. Log out, log in as demo-client@craxinno.com → /client portal
 10. Log in as demo-rep@craxinno.com → see only their own-assigned leads
`);
}

main()
  .catch((err) => {
    console.error("seed-demo failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
