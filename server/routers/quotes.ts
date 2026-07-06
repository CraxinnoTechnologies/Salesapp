import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { publicProcedure, roleProcedure, router, staffProcedure } from "@/server/trpc";
import {
  QuoteServiceError,
  acceptQuoteByShareToken,
  createQuote,
  getQuote,
  getQuoteByShareToken,
  listQuotes,
  markQuoteViewedByShareToken,
  rejectQuoteByShareToken,
  sendQuote,
  updateQuote,
} from "@/server/services/quotes";
import { QuoteStatus, Role } from "@prisma/client";

const writerGate = roleProcedure([Role.COMPANY_ADMIN, Role.MANAGER, Role.SALES_REP]);

const lineItemSchema = z.object({
  description: z.string().min(1).max(500),
  qty: z.string().regex(/^\d+(\.\d+)?$/),
  unitPrice: z.string().regex(/^\d+(\.\d+)?$/),
  taxRate: z.string().regex(/^\d+(\.\d+)?$/).optional(),
});

const createQuoteSchema = z.object({
  contactId: z.string(),
  leadId: z.string().nullable().optional(),
  projectId: z.string().nullable().optional(),
  currency: z.string().length(3).optional(),
  validUntil: z.coerce.date().nullable().optional(),
  notes: z.string().max(4000).optional(),
  termsText: z.string().max(8000).optional(),
  items: z.array(lineItemSchema).min(1),
});

function mapQuoteError(err: unknown): never {
  if (err instanceof QuoteServiceError) {
    const map = {
      QUOTE_NOT_FOUND: "NOT_FOUND",
      QUOTE_NOT_DRAFT: "BAD_REQUEST",
      QUOTE_NOT_SENT: "BAD_REQUEST",
      INVALID_ITEMS: "BAD_REQUEST",
      INTERNAL: "INTERNAL_SERVER_ERROR",
    } as const;
    throw new TRPCError({ code: map[err.code], message: err.message });
  }
  throw err;
}

export const quotesRouter = router({
  list: staffProcedure
    .input(
      z
        .object({
          status: z.nativeEnum(QuoteStatus).optional(),
          contactId: z.string().optional(),
        })
        .optional(),
    )
    .query(({ input }) => listQuotes(input)),

  get: staffProcedure.input(z.object({ id: z.string() })).query(async ({ input }) => {
    const q = await getQuote(input.id);
    if (!q) throw new TRPCError({ code: "NOT_FOUND", message: "Quote not found" });
    return q;
  }),

  create: writerGate
    .input(createQuoteSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        return await createQuote(
          { ...input, authorId: ctx.session!.user.id },
          ctx.session!.user.id,
        );
      } catch (err) {
        mapQuoteError(err);
      }
    }),

  update: writerGate
    .input(z.object({ id: z.string(), patch: createQuoteSchema.partial() }))
    .mutation(async ({ ctx, input }) => {
      try {
        return await updateQuote(input.id, input.patch, ctx.session!.user.id);
      } catch (err) {
        mapQuoteError(err);
      }
    }),

  send: writerGate
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      try {
        return await sendQuote(input.id, ctx.session!.user.id);
      } catch (err) {
        mapQuoteError(err);
      }
    }),

  // ---- Public share-token endpoints ----

  publicGet: publicProcedure
    .input(z.object({ token: z.string().min(10) }))
    .query(async ({ input }) => {
      const q = await getQuoteByShareToken(input.token);
      if (!q) throw new TRPCError({ code: "NOT_FOUND", message: "Quote not found" });
      // Fire-and-forget mark-viewed.
      await markQuoteViewedByShareToken(input.token).catch(() => undefined);
      return q;
    }),

  publicAccept: publicProcedure
    .input(z.object({ token: z.string().min(10) }))
    .mutation(async ({ input }) => {
      try {
        return await acceptQuoteByShareToken(input.token);
      } catch (err) {
        mapQuoteError(err);
      }
    }),

  publicReject: publicProcedure
    .input(z.object({ token: z.string().min(10) }))
    .mutation(async ({ input }) => {
      try {
        await rejectQuoteByShareToken(input.token);
        return { ok: true as const };
      } catch (err) {
        mapQuoteError(err);
      }
    }),
});
