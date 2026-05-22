import { z } from "zod";

import { roleProcedure, router } from "@/server/trpc";
import {
  createMilestone,
  deleteMilestone,
  listMilestones,
  updateMilestone,
} from "@/server/services/milestones";
import { MilestoneStatus, Role } from "@prisma/client";

const writerGate = roleProcedure([Role.COMPANY_ADMIN, Role.MANAGER, Role.TEAM_MEMBER]);

const milestoneInput = z.object({
  title: z.string().min(1).max(200),
  description: z.string().max(2000).optional(),
  dueDate: z.coerce.date().nullable().optional(),
  status: z.nativeEnum(MilestoneStatus).optional(),
});

export const milestonesRouter = router({
  list: roleProcedure([Role.COMPANY_ADMIN, Role.MANAGER, Role.TEAM_MEMBER, Role.SALES_REP])
    .input(z.object({ projectId: z.string() }))
    .query(({ ctx, input }) => listMilestones(input.projectId, ctx.tenant!.companyId)),

  create: writerGate
    .input(z.object({ projectId: z.string(), data: milestoneInput }))
    .mutation(({ ctx, input }) =>
      createMilestone(input.projectId, ctx.tenant!.companyId, input.data, ctx.session!.user.id),
    ),

  update: writerGate
    .input(z.object({ id: z.string(), patch: milestoneInput.partial() }))
    .mutation(({ ctx, input }) =>
      updateMilestone(input.id, ctx.tenant!.companyId, input.patch, ctx.session!.user.id),
    ),

  delete: roleProcedure([Role.COMPANY_ADMIN, Role.MANAGER])
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      await deleteMilestone(input.id, ctx.tenant!.companyId, ctx.session!.user.id);
      return { ok: true as const };
    }),
});
