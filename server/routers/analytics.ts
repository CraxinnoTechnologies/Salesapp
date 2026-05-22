import { z } from "zod";

import { companyProcedure, roleProcedure, router } from "@/server/trpc";
import {
  computeConversion,
  conversionScopeForRoles,
} from "@/server/services/analytics/conversion";
import { computeLeaderboard, computePersonalStats } from "@/server/services/analytics/leaderboard";
import { computeRevenue } from "@/server/services/analytics/revenue";
import { Role } from "@prisma/client";

const periodSchema = z.enum(["MONTH", "QUARTER", "YEAR", "ALL"]);

// Manager/Admin/SuperAdmin only — Revenue and Leaderboard cover everyone in
// the workspace. Personal analytics live on a separate procedure that any
// authed tenant member can call for themselves.
const managerGate = roleProcedure([Role.COMPANY_ADMIN, Role.MANAGER]);

export const analyticsRouter = router({
  conversion: companyProcedure
    .input(z.object({ period: periodSchema.default("MONTH") }))
    .query(({ ctx, input }) => {
      const scope = conversionScopeForRoles(ctx.session!.user.id, ctx.session!.user.roles);
      return computeConversion(scope, input.period);
    }),

  revenue: managerGate
    .input(z.object({ months: z.number().int().min(1).max(36).default(12) }))
    .query(({ input }) => computeRevenue({ months: input.months })),

  leaderboard: managerGate
    .input(z.object({ period: periodSchema.default("MONTH") }))
    .query(({ input }) => computeLeaderboard(input.period)),

  personal: companyProcedure
    .input(z.object({ period: periodSchema.default("MONTH") }))
    .query(({ ctx, input }) => computePersonalStats(ctx.session!.user.id, input.period)),
});
