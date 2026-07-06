import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { companyProcedure, roleProcedure, router } from "@/server/trpc";
import {
  addMember,
  createProject,
  getProject,
  listProjects,
  projectScopeForRoles,
  removeMember,
  updateProject,
} from "@/server/services/projects";
import { ProjectStatus, Role } from "@prisma/client";

const writerGate = roleProcedure([Role.COMPANY_ADMIN, Role.MANAGER]);

const projectInputSchema = z.object({
  name: z.string().min(1).max(200),
  contactId: z.string(),
  description: z.string().max(4000).optional(),
  status: z.nativeEnum(ProjectStatus).optional(),
  startDate: z.coerce.date().nullable().optional(),
  deliveryDate: z.coerce.date().nullable().optional(),
  quoteId: z.string().nullable().optional(),
});

export const projectsRouter = router({
  list: companyProcedure
    .input(z.object({ status: z.nativeEnum(ProjectStatus).optional() }).optional())
    .query(({ ctx, input }) => {
      const scope = projectScopeForRoles(ctx.session!.user.id, ctx.session!.user.roles);
      return listProjects(scope, input);
    }),

  get: companyProcedure.input(z.object({ id: z.string() })).query(async ({ ctx, input }) => {
    const scope = projectScopeForRoles(ctx.session!.user.id, ctx.session!.user.roles);
    const p = await getProject(input.id, scope);
    if (!p) throw new TRPCError({ code: "NOT_FOUND", message: "Project not found" });
    return p;
  }),

  create: writerGate.input(projectInputSchema).mutation(({ ctx, input }) =>
    createProject(input, ctx.session!.user.id),
  ),

  update: writerGate
    .input(z.object({ id: z.string(), patch: projectInputSchema.partial() }))
    .mutation(({ ctx, input }) => updateProject(input.id, input.patch, ctx.session!.user.id)),

  addMember: writerGate
    .input(z.object({ projectId: z.string(), userId: z.string(), role: z.string().optional() }))
    .mutation(async ({ ctx, input }) => {
      try {
        await addMember(input.projectId, input.userId, input.role ?? null, ctx.session!.user.id);
      } catch {
        // Project or user not in this tenant → 404, not a 500.
        throw new TRPCError({ code: "NOT_FOUND", message: "Project or user not found" });
      }
      return { ok: true as const };
    }),

  removeMember: writerGate
    .input(z.object({ projectId: z.string(), userId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      try {
        await removeMember(input.projectId, input.userId, ctx.session!.user.id);
      } catch {
        throw new TRPCError({ code: "NOT_FOUND", message: "Project not found" });
      }
      return { ok: true as const };
    }),
});
