import { z } from "zod";

import { roleProcedure, router } from "@/server/trpc";
import { createTask, deleteTask, listTasks, updateTask } from "@/server/services/tasks";
import { Role, TaskStatus } from "@prisma/client";

const writerGate = roleProcedure([Role.COMPANY_ADMIN, Role.MANAGER, Role.TEAM_MEMBER]);

const taskInput = z.object({
  title: z.string().min(1).max(200),
  description: z.string().max(2000).optional(),
  status: z.nativeEnum(TaskStatus).optional(),
  dueDate: z.coerce.date().nullable().optional(),
  milestoneId: z.string().nullable().optional(),
  assigneeId: z.string().nullable().optional(),
});

export const tasksRouter = router({
  list: roleProcedure([Role.COMPANY_ADMIN, Role.MANAGER, Role.TEAM_MEMBER, Role.SALES_REP])
    .input(
      z.object({
        projectId: z.string(),
        status: z.nativeEnum(TaskStatus).optional(),
        milestoneId: z.string().optional(),
        assigneeId: z.string().optional(),
      }),
    )
    .query(({ ctx, input }) =>
      listTasks(input.projectId, ctx.tenant!.companyId, {
        status: input.status,
        milestoneId: input.milestoneId,
        assigneeId: input.assigneeId,
      }),
    ),

  create: writerGate
    .input(z.object({ projectId: z.string(), data: taskInput }))
    .mutation(({ ctx, input }) =>
      createTask(input.projectId, ctx.tenant!.companyId, input.data, ctx.session!.user.id),
    ),

  update: writerGate
    .input(z.object({ id: z.string(), patch: taskInput.partial() }))
    .mutation(({ ctx, input }) =>
      updateTask(input.id, ctx.tenant!.companyId, input.patch, ctx.session!.user.id),
    ),

  delete: roleProcedure([Role.COMPANY_ADMIN, Role.MANAGER])
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      await deleteTask(input.id, ctx.tenant!.companyId, ctx.session!.user.id);
      return { ok: true as const };
    }),
});
