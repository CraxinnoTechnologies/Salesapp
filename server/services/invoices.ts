import "server-only";

import { randomBytes } from "node:crypto";

import { Prisma, db, getTenantContext, runWithTenantContext, tenantData } from "@/lib/db";
import { logActivity } from "@/server/services/activity";
import { computeLineItem, computeTotals } from "@/server/services/money";
import { issueNumber } from "@/server/services/numbering";
import { InvoiceStatus, type Quote, type QuoteItem } from "@prisma/client";

const INVOICE_DUE_DAYS_DEFAULT = 14;

export type InvoiceItemInput = {
  description: string;
  qty: string;
  unitPrice: string;
  taxRate?: string;
};

export type CreateInvoiceInput = {
  contactId: string;
  quoteId?: string | null;
  projectId?: string | null; // bill project work directly, no quote needed
  milestoneId?: string | null; // bill a specific milestone (one invoice each)
  currency?: string;
  dueDate?: Date;
  notes?: string;
  items: InvoiceItemInput[];
};

export class InvoiceServiceError extends Error {
  constructor(
    public code: "INVOICE_NOT_FOUND" | "INVALID_ITEMS" | "INTERNAL",
    message: string,
  ) {
    super(message);
    this.name = "InvoiceServiceError";
  }
}

function tenantCompanyId(): string {
  const ctx = getTenantContext();
  if (ctx.kind !== "tenant") throw new Error("invoices service requires tenant context");
  return ctx.companyId;
}

function generateShareToken(): string {
  return randomBytes(24).toString("base64url");
}

export async function listInvoices(filter?: { status?: InvoiceStatus; contactId?: string }) {
  return db.invoice.findMany({
    where: { status: filter?.status, contactId: filter?.contactId },
    orderBy: { issuedAt: "desc" },
    select: {
      id: true,
      invoiceNumber: true,
      status: true,
      total: true,
      currency: true,
      issuedAt: true,
      dueDate: true,
      paidAt: true,
      contact: { select: { id: true, name: true, organization: true } },
    },
  });
}

/**
 * Client-portal invoice listing. Filters down to invoices for contacts whose
 * `clientUserId` matches the calling user — so a client only sees their own.
 */
export async function listInvoicesForClient(clientUserId: string) {
  return db.invoice.findMany({
    where: { contact: { clientUserId } },
    orderBy: { issuedAt: "desc" },
    select: {
      id: true,
      invoiceNumber: true,
      status: true,
      total: true,
      currency: true,
      issuedAt: true,
      dueDate: true,
      paidAt: true,
      shareToken: true,
    },
  });
}

/** Same scoping as listInvoicesForClient, single row. */
export async function getInvoiceForClient(id: string, clientUserId: string) {
  return db.invoice.findFirst({
    where: { id, contact: { clientUserId } },
    include: {
      contact: true,
      items: { orderBy: { order: "asc" } },
    },
  });
}

export async function getInvoice(id: string) {
  return db.invoice.findUnique({
    where: { id },
    include: {
      contact: true,
      quote: { select: { id: true, quoteNumber: true } },
      milestone: { select: { id: true, title: true, projectId: true } },
      items: { orderBy: { order: "asc" } },
    },
  });
}

export async function createInvoice(input: CreateInvoiceInput, actorUserId: string) {
  if (input.items.length === 0) {
    throw new InvoiceServiceError("INVALID_ITEMS", "Need at least one line item");
  }
  const companyId = tenantCompanyId();

  const [contact, project, milestone, company] = await Promise.all([
    db.$raw.contact.findFirst({
      where: { id: input.contactId, companyId },
      select: { id: true },
    }),
    input.projectId
      ? db.$raw.project.findFirst({
          where: { id: input.projectId, companyId },
          select: { id: true },
        })
      : Promise.resolve(null),
    input.milestoneId
      ? db.$raw.milestone.findFirst({
          where: { id: input.milestoneId, project: { companyId } },
          select: { id: true, projectId: true, invoice: { select: { invoiceNumber: true } } },
        })
      : Promise.resolve(null),
    db.$raw.company.findUnique({
      where: { id: companyId },
      select: { defaultCurrency: true },
    }),
  ]);
  if (!contact) throw new InvoiceServiceError("INVALID_ITEMS", "Contact not in tenant");
  if (input.projectId && !project) {
    throw new InvoiceServiceError("INVALID_ITEMS", "Project not in tenant");
  }
  if (input.milestoneId) {
    if (!milestone) throw new InvoiceServiceError("INVALID_ITEMS", "Milestone not in tenant");
    if (input.projectId && milestone.projectId !== input.projectId) {
      throw new InvoiceServiceError(
        "INVALID_ITEMS",
        "That milestone belongs to a different project",
      );
    }
    if (milestone.invoice) {
      throw new InvoiceServiceError(
        "INVALID_ITEMS",
        `This milestone is already billed on ${milestone.invoice.invoiceNumber}`,
      );
    }
  }
  // A milestone always ties its invoice to its project, even when the caller
  // only supplied the milestone.
  const projectId = input.projectId ?? milestone?.projectId ?? null;

  const computedItems = input.items.map((raw, idx) => {
    const c = computeLineItem(raw);
    return {
      description: raw.description.trim(),
      qty: new Prisma.Decimal(raw.qty || "0"),
      unitPrice: new Prisma.Decimal(raw.unitPrice || "0"),
      taxRate: new Prisma.Decimal(raw.taxRate || "0"),
      taxAmount: c.taxAmount,
      total: c.total,
      order: idx,
    };
  });
  const totals = computeTotals(input.items);

  // Sequence numbers only after validation passes — a thrown error above must
  // not burn an invoice number.
  const invoiceNumber = await issueNumber("INV");
  const currency = input.currency || company?.defaultCurrency || "USD";

  const dueDate =
    input.dueDate ?? new Date(Date.now() + INVOICE_DUE_DAYS_DEFAULT * 24 * 60 * 60 * 1000);

  const invoice = await db.invoice.create({
    data: tenantData<Prisma.InvoiceUncheckedCreateInput>({
      contactId: input.contactId,
      quoteId: input.quoteId || null,
      projectId,
      milestoneId: input.milestoneId || null,
      invoiceNumber,
      status: InvoiceStatus.DRAFT,
      subtotal: totals.subtotal,
      taxAmount: totals.taxAmount,
      total: totals.total,
      currency,
      dueDate,
      notes: input.notes?.trim() || null,
      items: { create: computedItems },
    }),
  });

  await logActivity({
    userId: actorUserId,
    entityType: "Invoice",
    entityId: invoice.id,
    action: "created",
    metadata: { invoiceNumber, total: totals.total.toFixed(2), currency },
  });

  return invoice;
}

// Issue an invoice number for a given company. Wraps issueNumber in the
// tenant context — used by the quote-accept flow which doesn't carry one.
export async function issueInvoiceNumberForCompany(companyId: string): Promise<string> {
  let invoiceNumber!: string;
  await runWithTenantContext({ kind: "tenant", companyId }, async () => {
    invoiceNumber = await issueNumber("INV");
  });
  return invoiceNumber;
}

// Called from acceptQuoteByShareToken — runs inside an existing transaction.
// Bypasses the tenant extension because we already verified ownership. The
// invoice number must be allocated *outside* this transaction because the
// numbering counter uses its own transaction and Supabase's transaction-mode
// pooler refuses nested transactions.
export async function createInvoiceFromAcceptedQuote(
  tx: Prisma.TransactionClient,
  quote: Quote & { items: QuoteItem[] },
  invoiceNumber: string,
): Promise<string> {
  const dueDate = new Date(Date.now() + INVOICE_DUE_DAYS_DEFAULT * 24 * 60 * 60 * 1000);
  const shareToken = generateShareToken();

  const invoice = await tx.invoice.create({
    data: {
      companyId: quote.companyId,
      quoteId: quote.id,
      // A change-request quote carries its project — the invoice follows it
      // so project financials stay complete.
      projectId: quote.projectId,
      contactId: quote.contactId,
      invoiceNumber,
      status: InvoiceStatus.SENT,
      subtotal: quote.subtotal,
      taxAmount: quote.taxAmount,
      total: quote.total,
      currency: quote.currency,
      dueDate,
      shareToken,
      items: {
        create: quote.items.map((item, idx) => ({
          description: item.description,
          qty: item.qty,
          unitPrice: item.unitPrice,
          taxRate: item.taxRate,
          taxAmount: item.taxAmount,
          total: item.total,
          order: idx,
        })),
      },
    },
    select: { id: true },
  });

  return invoice.id;
}

/**
 * Link (or unlink, with null) an existing invoice to a milestone. Same
 * guards as create-time linking: one invoice per milestone, same tenant,
 * same project. Linking also adopts the milestone's project when the
 * invoice wasn't project-linked yet; unlinking leaves the project alone.
 */
export async function setInvoiceMilestone(
  invoiceId: string,
  milestoneId: string | null,
  actorUserId: string,
) {
  const companyId = tenantCompanyId();

  const invoice = await db.$raw.invoice.findFirst({
    where: { id: invoiceId, companyId },
    select: { id: true, invoiceNumber: true, projectId: true, milestoneId: true },
  });
  if (!invoice) throw new InvoiceServiceError("INVOICE_NOT_FOUND", "Invoice not found");

  let projectId = invoice.projectId;
  if (milestoneId) {
    const milestone = await db.$raw.milestone.findFirst({
      where: { id: milestoneId, project: { companyId } },
      select: { id: true, projectId: true, invoice: { select: { id: true, invoiceNumber: true } } },
    });
    if (!milestone) throw new InvoiceServiceError("INVALID_ITEMS", "Milestone not in tenant");
    if (milestone.invoice && milestone.invoice.id !== invoice.id) {
      throw new InvoiceServiceError(
        "INVALID_ITEMS",
        `That milestone is already billed on ${milestone.invoice.invoiceNumber}`,
      );
    }
    if (invoice.projectId && invoice.projectId !== milestone.projectId) {
      throw new InvoiceServiceError(
        "INVALID_ITEMS",
        "That milestone belongs to a different project than this invoice",
      );
    }
    projectId = milestone.projectId;
  }

  const updated = await db.$raw.invoice.update({
    where: { id: invoice.id },
    data: { milestoneId, projectId },
    select: { id: true, invoiceNumber: true, milestoneId: true, projectId: true },
  });

  await logActivity({
    userId: actorUserId,
    entityType: "Invoice",
    entityId: invoice.id,
    action: "updated",
    metadata: milestoneId
      ? { milestoneLinked: milestoneId }
      : { milestoneUnlinked: invoice.milestoneId },
  });

  return updated;
}

export async function sendInvoice(id: string, actorUserId: string) {
  const existing = await db.invoice.findUnique({
    where: { id },
    select: { status: true, shareToken: true },
  });
  if (!existing) throw new InvoiceServiceError("INVOICE_NOT_FOUND", "Invoice not found");

  const shareToken = existing.shareToken ?? generateShareToken();

  const invoice = await db.invoice.update({
    where: { id },
    data: {
      status: existing.status === InvoiceStatus.DRAFT ? InvoiceStatus.SENT : existing.status,
      shareToken,
    },
  });

  await logActivity({
    userId: actorUserId,
    entityType: "Invoice",
    entityId: id,
    action: existing.status === InvoiceStatus.DRAFT ? "status_changed" : "updated",
    metadata:
      existing.status === InvoiceStatus.DRAFT
        ? { from: InvoiceStatus.DRAFT, to: InvoiceStatus.SENT }
        : undefined,
  });

  try {
    const { sendInvoiceEmail } = await import("@/lib/email/templates");
    await sendInvoiceEmail(invoice.id, shareToken);
  } catch (err) {
    console.error("sendInvoiceEmail failed (continuing):", err);
  }

  return { ...invoice, shareToken };
}

// Public — for the /i/[token] page.
export async function getInvoiceByShareToken(token: string) {
  return db.$raw.invoice.findUnique({
    where: { shareToken: token },
    include: {
      company: { select: { name: true, subdomain: true, gstin: true } },
      contact: true,
      items: { orderBy: { order: "asc" } },
    },
  });
}

// Called from payment webhooks (Stripe + Razorpay) — bypasses tenant
// extension because we look up by Stripe/Razorpay id and the row carries
// companyId.
export async function markInvoicePaidById(
  invoiceId: string,
  paymentRef: string,
): Promise<void> {
  const existing = await db.$raw.invoice.findUnique({
    where: { id: invoiceId },
    select: { id: true, status: true, companyId: true, total: true, currency: true },
  });
  if (!existing) return;
  if (existing.status === InvoiceStatus.PAID) return;

  await db.$raw.invoice.update({
    where: { id: invoiceId },
    data: {
      status: InvoiceStatus.PAID,
      paidAt: new Date(),
      paymentRef,
    },
  });

  // Activity log: skip on webhook-driven mark-paid because Activity.userId is
  // FK-constrained to User and we have no acting user. The paidAt + paymentRef
  // columns already capture the transition durably. A nullable user is a
  // schema change for a later phase.
  console.error(
    `Invoice ${invoiceId} marked PAID via ${paymentRef}; company ${existing.companyId}, total ${existing.total} ${existing.currency}`,
  );

  try {
    const { sendPaymentReceivedEmail } = await import("@/lib/email/templates");
    await sendPaymentReceivedEmail(invoiceId);
  } catch (err) {
    console.error("sendPaymentReceivedEmail failed (continuing):", err);
  }
}
