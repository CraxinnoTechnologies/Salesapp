import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { companyProcedure, roleProcedure, router } from "@/server/trpc";
import {
  createLead,
  deleteLead,
  getLead,
  leadScopeForRoles,
  listLeads,
  updateLead,
  updateLeadStatus,
} from "@/server/services/leads";
import { LeadStatus, Role } from "@prisma/client";

const writerGate = roleProcedure([Role.COMPANY_ADMIN, Role.MANAGER, Role.SALES_REP]);

const leadInputSchema = z.object({
  contactId: z.string().nullable().optional(),
  source: z.string().max(120).optional(),
  status: z.nativeEnum(LeadStatus).optional(),
  value: z
    .string()
    .regex(/^\d+(\.\d{1,2})?$/, "Decimal expected")
    .optional()
    .nullable(),
  assignedToId: z.string().nullable().optional(),
  notes: z.string().max(2000).optional(),
});

export const leadsRouter = router({
  list: companyProcedure
    .input(
      z
        .object({
          status: z.nativeEnum(LeadStatus).optional(),
          assignedToId: z.string().optional(),
          contactId: z.string().optional(),
        })
        .optional(),
    )
    .query(({ ctx, input }) => {
      const scope = leadScopeForRoles(ctx.session!.user.id, ctx.session!.user.roles);
      return listLeads(input ?? {}, scope);
    }),

  get: companyProcedure.input(z.object({ id: z.string() })).query(async ({ ctx, input }) => {
    const scope = leadScopeForRoles(ctx.session!.user.id, ctx.session!.user.roles);
    const lead = await getLead(input.id, scope);
    if (!lead) throw new TRPCError({ code: "NOT_FOUND", message: "Lead not found" });
    return lead;
  }),

  create: writerGate.input(leadInputSchema).mutation(({ ctx, input }) =>
    createLead(input, ctx.session!.user.id),
  ),

  update: writerGate
    .input(z.object({ id: z.string(), patch: leadInputSchema }))
    .mutation(({ ctx, input }) => updateLead(input.id, input.patch, ctx.session!.user.id)),

  setStatus: writerGate
    .input(z.object({ id: z.string(), status: z.nativeEnum(LeadStatus) }))
    .mutation(({ ctx, input }) => updateLeadStatus(input.id, input.status, ctx.session!.user.id)),

  delete: roleProcedure([Role.COMPANY_ADMIN, Role.MANAGER])
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      await deleteLead(input.id, ctx.session!.user.id);
      return { ok: true as const };
    }),
});
