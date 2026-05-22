import { z } from "zod";

import { roleProcedure, router } from "@/server/trpc";
import {
  createUpdate,
  deleteUpdate,
  listUpdates,
} from "@/server/services/projectUpdates";
import { Role } from "@prisma/client";

const writerGate = roleProcedure([Role.COMPANY_ADMIN, Role.MANAGER, Role.TEAM_MEMBER]);

export const projectUpdatesRouter = router({
  list: roleProcedure([Role.COMPANY_ADMIN, Role.MANAGER, Role.TEAM_MEMBER, Role.SALES_REP, Role.CLIENT])
    .input(z.object({ projectId: z.string() }))
    .query(({ ctx, input }) =>
      listUpdates(input.projectId, ctx.tenant!.companyId, {
        clientOnly: ctx.session!.user.roles.includes(Role.CLIENT),
      }),
    ),

  create: writerGate
    .input(
      z.object({
        projectId: z.string(),
        title: z.string().min(1).max(200),
        body: z.string().min(1).max(8000),
        visibleToClient: z.boolean().optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      createUpdate(
        input.projectId,
        ctx.tenant!.companyId,
        ctx.session!.user.id,
        { title: input.title, body: input.body, visibleToClient: input.visibleToClient },
        ctx.session!.user.id,
      ),
    ),

  delete: writerGate
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      await deleteUpdate(input.id, ctx.tenant!.companyId, ctx.session!.user.id);
      return { ok: true as const };
    }),
});
