import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { roleProcedure, router } from "@/server/trpc";
import {
  activateSubscription,
  getBillingOverview,
  SubscriptionServiceError,
} from "@/server/services/subscriptions";
import { Role } from "@prisma/client";

// Spec §6.3: /settings/billing is CompanyAdmin-only.
const billingAdminProcedure = roleProcedure([Role.COMPANY_ADMIN]);

export const billingRouter = router({
  overview: billingAdminProcedure.query(() => getBillingOverview()),

  selectPlan: billingAdminProcedure
    .input(z.object({ planId: z.string().min(1) }))
    .mutation(async ({ input }) => {
      try {
        return await activateSubscription(input.planId);
      } catch (err) {
        if (err instanceof SubscriptionServiceError) {
          throw new TRPCError({ code: "BAD_REQUEST", message: err.message });
        }
        throw err;
      }
    }),
});
