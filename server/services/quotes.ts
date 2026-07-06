// Quotes service. Status transitions: DRAFT → SENT → (VIEWED) → ACCEPTED|REJECTED
// (or EXPIRED via cron later). Line-item totals are computed here, not trusted
// from client input.

import "server-only";

import { randomBytes } from "node:crypto";

import { Prisma, db, getTenantContext, tenantData } from "@/lib/db";
import { logActivity } from "@/server/services/activity";
import { computeLineItem, computeTotals } from "@/server/services/money";
import { issueNumber } from "@/server/services/numbering";
import { QuoteStatus } from "@prisma/client";

export type QuoteItemInput = {
  description: string;
  qty: string;
  unitPrice: string;
  taxRate?: string;
};

export type CreateQuoteInput = {
  contactId: string;
  leadId?: string | null;
  projectId?: string | null; // change-request quote on an existing project
  authorId: string;
  currency?: string;
  validUntil?: Date | null;
  notes?: string;
  termsText?: string;
  items: QuoteItemInput[];
};

export type UpdateQuoteInput = Partial<Omit<CreateQuoteInput, "authorId">>;

export class QuoteServiceError extends Error {
  constructor(
    public code:
      | "QUOTE_NOT_FOUND"
      | "QUOTE_NOT_DRAFT"
      | "QUOTE_NOT_SENT"
      | "INVALID_ITEMS"
      | "INTERNAL",
    message: string,
  ) {
    super(message);
    this.name = "QuoteServiceError";
  }
}

function tenantCompanyId(): string {
  const ctx = getTenantContext();
  if (ctx.kind !== "tenant") throw new Error("quotes service requires tenant context");
  return ctx.companyId;
}

function generateShareToken(): string {
  return randomBytes(24).toString("base64url");
}

export async function listQuotes(filter?: { status?: QuoteStatus; contactId?: string }) {
  return db.quote.findMany({
    where: {
      status: filter?.status,
      contactId: filter?.contactId,
    },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      quoteNumber: true,
      status: true,
      total: true,
      currency: true,
      validUntil: true,
      createdAt: true,
      contact: { select: { id: true, name: true, organization: true } },
      author: { select: { id: true, name: true } },
    },
  });
}

export async function getQuote(id: string) {
  return db.quote.findUnique({
    where: { id },
    include: {
      contact: true,
      author: { select: { id: true, name: true, email: true } },
      lead: { select: { id: true, status: true } },
      items: { orderBy: { order: "asc" } },
      project: { select: { id: true, name: true } },
    },
  });
}

export async function createQuote(input: CreateQuoteInput, actorUserId: string) {
  if (input.items.length === 0) {
    throw new QuoteServiceError("INVALID_ITEMS", "A quote needs at least one line item");
  }

  const companyId = tenantCompanyId();

  // Verify contact + lead + project belong to this tenant before assignment;
  // grab the company's default currency in the same round-trip.
  const [contact, lead, project, company] = await Promise.all([
    db.$raw.contact.findFirst({
      where: { id: input.contactId, companyId },
      select: { id: true },
    }),
    input.leadId
      ? db.$raw.lead.findFirst({
          where: { id: input.leadId, companyId },
          select: { id: true },
        })
      : Promise.resolve(null),
    input.projectId
      ? db.$raw.project.findFirst({
          where: { id: input.projectId, companyId },
          select: { id: true },
        })
      : Promise.resolve(null),
    db.$raw.company.findUnique({
      where: { id: companyId },
      select: { defaultCurrency: true },
    }),
  ]);
  if (!contact) throw new QuoteServiceError("INVALID_ITEMS", "Contact not in tenant");
  if (input.leadId && !lead) throw new QuoteServiceError("INVALID_ITEMS", "Lead not in tenant");
  if (input.projectId && !project) {
    throw new QuoteServiceError("INVALID_ITEMS", "Project not in tenant");
  }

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
  // not burn a quote number.
  const quoteNumber = await issueNumber("Q");
  const currency = input.currency || company?.defaultCurrency || "USD";

  const quote = await db.quote.create({
    data: tenantData<Prisma.QuoteUncheckedCreateInput>({
      contactId: input.contactId,
      leadId: input.leadId || null,
      projectId: input.projectId || null,
      authorId: actorUserId,
      quoteNumber,
      status: QuoteStatus.DRAFT,
      subtotal: totals.subtotal,
      taxAmount: totals.taxAmount,
      total: totals.total,
      currency,
      validUntil: input.validUntil ?? null,
      notes: input.notes?.trim() || null,
      termsText: input.termsText?.trim() || null,
      items: { create: computedItems },
    }),
  });

  await logActivity({
    userId: actorUserId,
    entityType: "Quote",
    entityId: quote.id,
    action: "created",
    metadata: { quoteNumber, total: totals.total.toFixed(2), currency },
  });

  return quote;
}

export async function updateQuote(
  id: string,
  input: UpdateQuoteInput,
  actorUserId: string,
) {
  const existing = await db.quote.findUnique({
    where: { id },
    select: { status: true, companyId: true },
  });
  if (!existing) throw new QuoteServiceError("QUOTE_NOT_FOUND", "Quote not found");
  if (existing.status !== QuoteStatus.DRAFT) {
    throw new QuoteServiceError(
      "QUOTE_NOT_DRAFT",
      "Only DRAFT quotes can be edited. Clone it to make a new one.",
    );
  }
  if (input.projectId) {
    const project = await db.$raw.project.findFirst({
      where: { id: input.projectId, companyId: existing.companyId },
      select: { id: true },
    });
    if (!project) throw new QuoteServiceError("INVALID_ITEMS", "Project not in tenant");
  }

  // Recompute totals if items provided.
  const computedItems = input.items?.map((raw, idx) => {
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
  const totals = input.items ? computeTotals(input.items) : null;

  const quote = await db.$raw.$transaction(async (tx) => {
    // Replace items wholesale if provided.
    if (computedItems) {
      await tx.quoteItem.deleteMany({ where: { quoteId: id } });
    }
    return tx.quote.update({
      where: { id },
      data: {
        contactId: input.contactId,
        leadId: input.leadId,
        projectId: input.projectId,
        currency: input.currency,
        validUntil: input.validUntil,
        notes: input.notes?.trim(),
        termsText: input.termsText?.trim(),
        ...(totals
          ? {
              subtotal: totals.subtotal,
              taxAmount: totals.taxAmount,
              total: totals.total,
            }
          : {}),
        ...(computedItems
          ? {
              items: { create: computedItems },
            }
          : {}),
      },
    });
  });

  await logActivity({
    userId: actorUserId,
    entityType: "Quote",
    entityId: id,
    action: "updated",
  });

  return quote;
}

export async function sendQuote(id: string, actorUserId: string) {
  const existing = await db.quote.findUnique({
    where: { id },
    select: { status: true, shareToken: true, contact: { select: { email: true } } },
  });
  if (!existing) throw new QuoteServiceError("QUOTE_NOT_FOUND", "Quote not found");
  if (existing.status !== QuoteStatus.DRAFT) {
    throw new QuoteServiceError("QUOTE_NOT_DRAFT", "Only DRAFT quotes can be sent");
  }

  const shareToken = existing.shareToken ?? generateShareToken();

  const quote = await db.quote.update({
    where: { id },
    data: {
      status: QuoteStatus.SENT,
      shareToken,
    },
  });

  await logActivity({
    userId: actorUserId,
    entityType: "Quote",
    entityId: id,
    action: "status_changed",
    metadata: { from: QuoteStatus.DRAFT, to: QuoteStatus.SENT },
  });

  // Email best-effort — see lib/email/resend.ts. Will no-op without keys.
  try {
    const { sendQuoteEmail } = await import("@/lib/email/templates");
    await sendQuoteEmail(quote.id, shareToken);
  } catch (err) {
    console.error("sendQuoteEmail failed (continuing):", err);
  }

  return { ...quote, shareToken };
}

// Public reads (called from the share-token route, no tenant context).
export async function getQuoteByShareToken(token: string) {
  const quote = await db.$raw.quote.findUnique({
    where: { shareToken: token },
    include: {
      company: { select: { name: true, subdomain: true, gstin: true } },
      contact: true,
      items: { orderBy: { order: "asc" } },
    },
  });
  if (!quote) return null;
  return quote;
}

export async function markQuoteViewedByShareToken(token: string): Promise<void> {
  // Only flip SENT → VIEWED; later states are terminal-ish.
  await db.$raw.quote.updateMany({
    where: { shareToken: token, status: QuoteStatus.SENT },
    data: { status: QuoteStatus.VIEWED },
  });
}

export async function acceptQuoteByShareToken(token: string): Promise<{
  quoteId: string;
  companyId: string;
  invoiceId: string | null;
}> {
  const quote = await db.$raw.quote.findUnique({
    where: { shareToken: token },
    include: { items: { orderBy: { order: "asc" } }, contact: true },
  });
  if (!quote) throw new QuoteServiceError("QUOTE_NOT_FOUND", "Quote not found");
  if (quote.status === QuoteStatus.ACCEPTED) {
    // Already accepted — idempotent.
    const existingInvoice = await db.$raw.invoice.findFirst({
      where: { quoteId: quote.id },
      select: { id: true },
    });
    return {
      quoteId: quote.id,
      companyId: quote.companyId,
      invoiceId: existingInvoice?.id ?? null,
    };
  }
  if (quote.status === QuoteStatus.REJECTED || quote.status === QuoteStatus.EXPIRED) {
    throw new QuoteServiceError("QUOTE_NOT_SENT", "Quote can no longer be accepted");
  }

  // Mark accepted + create invoice. Lazy import to avoid cycle.
  const { createInvoiceFromAcceptedQuote, issueInvoiceNumberForCompany } = await import(
    "@/server/services/invoices"
  );

  // Allocate the invoice number BEFORE the multi-row transaction. The
  // numbering counter has its own transaction; nesting it inside another
  // breaks under Supabase's transaction-mode pooler.
  const invoiceNumber = await issueInvoiceNumberForCompany(quote.companyId);

  const result = await db.$raw.$transaction(async (tx) => {
    await tx.quote.update({
      where: { id: quote.id },
      data: { status: QuoteStatus.ACCEPTED, acceptedAt: new Date() },
    });
    // If the quote was tied to a Lead, mark the lead WON.
    if (quote.leadId) {
      await tx.lead.update({
        where: { id: quote.leadId },
        data: { status: "WON", closedAt: new Date() },
      });
    }
    const invoiceId = await createInvoiceFromAcceptedQuote(tx, quote, invoiceNumber);
    return { invoiceId };
  });

  // Log activity inside the tenant context (using the quote author as actor —
  // we don't know who clicked Accept from the public route).
  const { runWithTenantContext } = await import("@/lib/db");
  await runWithTenantContext({ kind: "tenant", companyId: quote.companyId }, async () => {
    await logActivity({
      userId: quote.authorId,
      entityType: "Quote",
      entityId: quote.id,
      action: "status_changed",
      metadata: { from: quote.status, to: QuoteStatus.ACCEPTED },
    });
  });

  return { quoteId: quote.id, companyId: quote.companyId, invoiceId: result.invoiceId };
}

export async function rejectQuoteByShareToken(token: string): Promise<void> {
  const quote = await db.$raw.quote.findUnique({
    where: { shareToken: token },
    select: { id: true, companyId: true, status: true, authorId: true },
  });
  if (!quote) throw new QuoteServiceError("QUOTE_NOT_FOUND", "Quote not found");
  if (quote.status === QuoteStatus.ACCEPTED || quote.status === QuoteStatus.REJECTED) return;

  await db.$raw.quote.update({
    where: { id: quote.id },
    data: { status: QuoteStatus.REJECTED, rejectedAt: new Date() },
  });

  const { runWithTenantContext } = await import("@/lib/db");
  await runWithTenantContext({ kind: "tenant", companyId: quote.companyId }, async () => {
    await logActivity({
      userId: quote.authorId,
      entityType: "Quote",
      entityId: quote.id,
      action: "status_changed",
      metadata: { from: quote.status, to: QuoteStatus.REJECTED },
    });
  });
}
