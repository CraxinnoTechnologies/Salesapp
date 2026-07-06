import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { adminProcedure, router } from "@/server/trpc";
import {
  adminDashboardCounts,
  getCompanyDetail,
  listCompanies,
  listSubscriptions,
  listSuperAdmins,
} from "@/server/services/admin-queries";
import {
  createPlan,
  listPlans,
  togglePlanActive,
  updatePlan,
} from "@/server/services/plans";
import {
  suspendCompany,
  unsuspendCompany,
} from "@/server/services/companies";
import { BillingPeriod, CompanyStatus } from "@prisma/client";

const planInputSchema = z.object({
  name: z.string().min(1).max(64),
  basePrice: z.string().regex(/^\d+(\.\d{1,2})?$/, "Must be a non-negative decimal"),
  includedSeats: z.number().int().min(1).max(1000),
  extraSeatPrice: z.string().regex(/^\d+(\.\d{1,2})?$/, "Must be a non-negative decimal"),
  currency: z.string().length(3),
  billingPeriod: z.nativeEnum(BillingPeriod),
  trialDays: z.number().int().min(0).max(90),
  features: z.record(z.string(), z.boolean()),
});

export const adminRouter = router({
  dashboard: router({
    counts: adminProcedure.query(() => adminDashboardCounts()),
  }),

  admins: router({
    list: adminProcedure.query(() => listSuperAdmins()),
  }),

  companies: router({
    list: adminProcedure
      .input(
        z
          .object({
            status: z.nativeEnum(CompanyStatus).optional(),
            search: z.string().optional(),
          })
          .optional(),
      )
      .query(({ input }) => listCompanies(input)),
    get: adminProcedure
      .input(z.object({ id: z.string() }))
      .query(async ({ input }) => {
        const company = await getCompanyDetail(input.id);
        if (!company) {
          throw new TRPCError({ code: "NOT_FOUND", message: "Company not found" });
        }
        return company;
      }),
    suspend: adminProcedure
      .input(z.object({ id: z.string() }))
      .mutation(async ({ input }) => {
        await suspendCompany(input.id);
        return { ok: true as const };
      }),
    unsuspend: adminProcedure
      .input(z.object({ id: z.string() }))
      .mutation(async ({ input }) => {
        await unsuspendCompany(input.id);
        return { ok: true as const };
      }),
  }),

  subscriptions: router({
    list: adminProcedure.query(() => listSubscriptions()),
  }),

  plans: router({
    list: adminProcedure.query(() => listPlans()),
    create: adminProcedure.input(planInputSchema).mutation(({ input }) => createPlan(input)),
    update: adminProcedure
      .input(z.object({ id: z.string(), patch: planInputSchema.partial() }))
      .mutation(({ input }) => updatePlan(input.id, input.patch)),
    setActive: adminProcedure
      .input(z.object({ id: z.string(), isActive: z.boolean() }))
      .mutation(({ input }) => togglePlanActive(input.id, input.isActive)),
  }),
});
