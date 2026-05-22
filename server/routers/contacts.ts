import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { companyProcedure, roleProcedure, router } from "@/server/trpc";
import {
  createContact,
  deleteContact,
  getContact,
  listContacts,
  updateContact,
} from "@/server/services/contacts";
import { Role } from "@prisma/client";

// Anyone in the workspace can read contacts. Mutations are gated to roles
// that actually manage CRM data.
const writerGate = roleProcedure([Role.COMPANY_ADMIN, Role.MANAGER, Role.SALES_REP]);

const contactSchema = z.object({
  name: z.string().min(1).max(120),
  email: z.string().email().optional().or(z.literal("")),
  phone: z.string().max(40).optional(),
  organization: z.string().max(120).optional(),
  notes: z.string().max(2000).optional(),
});

export const contactsRouter = router({
  list: companyProcedure
    .input(z.object({ search: z.string().optional() }).optional())
    .query(({ input }) => listContacts(input)),

  get: companyProcedure.input(z.object({ id: z.string() })).query(async ({ input }) => {
    const contact = await getContact(input.id);
    if (!contact) {
      throw new TRPCError({ code: "NOT_FOUND", message: "Contact not found" });
    }
    return contact;
  }),

  create: writerGate.input(contactSchema).mutation(({ ctx, input }) =>
    createContact(input, ctx.session!.user.id),
  ),

  update: writerGate
    .input(z.object({ id: z.string(), patch: contactSchema.partial() }))
    .mutation(({ ctx, input }) => updateContact(input.id, input.patch, ctx.session!.user.id)),

  delete: roleProcedure([Role.COMPANY_ADMIN, Role.MANAGER])
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      await deleteContact(input.id, ctx.session!.user.id);
      return { ok: true as const };
    }),
});
