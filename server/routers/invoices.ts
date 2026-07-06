import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { publicProcedure, roleProcedure, router, staffProcedure } from "@/server/trpc";
import {
  InvoiceServiceError,
  createInvoice,
  getInvoice,
  getInvoiceByShareToken,
  getInvoiceForClient,
  listInvoices,
  listInvoicesForClient,
  sendInvoice,
  setInvoiceMilestone,
} from "@/server/services/invoices";
import { InvoiceStatus, Role } from "@prisma/client";

const writerGate = roleProcedure([Role.COMPANY_ADMIN, Role.MANAGER]);

const lineItemSchema = z.object({
  description: z.string().min(1).max(500),
  qty: z.string().regex(/^\d+(\.\d+)?$/),
  unitPrice: z.string().regex(/^\d+(\.\d+)?$/),
  taxRate: z.string().regex(/^\d+(\.\d+)?$/).optional(),
});

const createInvoiceSchema = z.object({
  contactId: z.string(),
  quoteId: z.string().nullable().optional(),
  projectId: z.string().nullable().optional(),
  milestoneId: z.string().nullable().optional(),
  currency: z.string().length(3).optional(),
  dueDate: z.coerce.date().optional(),
  notes: z.string().max(4000).optional(),
  items: z.array(lineItemSchema).min(1),
});

function mapInvoiceError(err: unknown): never {
  if (err instanceof InvoiceServiceError) {
    const map = {
      INVOICE_NOT_FOUND: "NOT_FOUND",
      INVALID_ITEMS: "BAD_REQUEST",
      INTERNAL: "INTERNAL_SERVER_ERROR",
    } as const;
    throw new TRPCError({ code: map[err.code], message: err.message });
  }
  throw err;
}

export const invoicesRouter = router({
  list: staffProcedure
    .input(
      z
        .object({
          status: z.nativeEnum(InvoiceStatus).optional(),
          contactId: z.string().optional(),
        })
        .optional(),
    )
    .query(({ input }) => listInvoices(input)),

  get: staffProcedure.input(z.object({ id: z.string() })).query(async ({ input }) => {
    const inv = await getInvoice(input.id);
    if (!inv) throw new TRPCError({ code: "NOT_FOUND", message: "Invoice not found" });
    return inv;
  }),

  create: writerGate.input(createInvoiceSchema).mutation(async ({ ctx, input }) => {
    try {
      return await createInvoice(input, ctx.session!.user.id);
    } catch (err) {
      mapInvoiceError(err);
    }
  }),

  setMilestone: writerGate
    .input(z.object({ id: z.string(), milestoneId: z.string().nullable() }))
    .mutation(async ({ ctx, input }) => {
      try {
        return await setInvoiceMilestone(input.id, input.milestoneId, ctx.session!.user.id);
      } catch (err) {
        mapInvoiceError(err);
      }
    }),

  send: writerGate.input(z.object({ id: z.string() })).mutation(async ({ ctx, input }) => {
    try {
      return await sendInvoice(input.id, ctx.session!.user.id);
    } catch (err) {
      mapInvoiceError(err);
    }
  }),

  publicGet: publicProcedure
    .input(z.object({ token: z.string().min(10) }))
    .query(async ({ input }) => {
      const inv = await getInvoiceByShareToken(input.token);
      if (!inv) throw new TRPCError({ code: "NOT_FOUND", message: "Invoice not found" });
      return inv;
    }),

  // --- Client portal ---

  listMine: roleProcedure([Role.CLIENT]).query(({ ctx }) =>
    listInvoicesForClient(ctx.session!.user.id),
  ),

  getMine: roleProcedure([Role.CLIENT])
    .input(z.object({ id: z.string() }))
    .query(async ({ ctx, input }) => {
      const inv = await getInvoiceForClient(input.id, ctx.session!.user.id);
      if (!inv) throw new TRPCError({ code: "NOT_FOUND", message: "Invoice not found" });
      return inv;
    }),
});
