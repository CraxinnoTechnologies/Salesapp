import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { publicProcedure, roleProcedure, router } from "@/server/trpc";
import {
  createProjectApp,
  deleteProjectApp,
  getProjectAppByToken,
  listProjectApps,
  ProjectAppServiceError,
  regenerateShareToken,
  setProjectAppStatus,
  setStoreUrl,
  submitIntakeByToken,
} from "@/server/services/projectApps";
import { AppPlatform, ProjectAppStatus, Role } from "@prisma/client";

const readerGate = roleProcedure([Role.COMPANY_ADMIN, Role.MANAGER, Role.TEAM_MEMBER, Role.SALES_REP]);
const writerGate = roleProcedure([Role.COMPANY_ADMIN, Role.MANAGER, Role.TEAM_MEMBER]);

function mapServiceError(err: unknown): never {
  if (err instanceof ProjectAppServiceError) {
    throw new TRPCError({
      code: err.code === "NOT_FOUND" ? "NOT_FOUND" : "FORBIDDEN",
      message: err.message,
    });
  }
  throw err;
}

export const projectAppsRouter = router({
  list: readerGate
    .input(z.object({ projectId: z.string() }))
    .query(({ ctx, input }) =>
      listProjectApps(input.projectId, ctx.tenant!.companyId).catch(mapServiceError),
    ),

  create: writerGate
    .input(
      z.object({
        projectId: z.string(),
        name: z.string().min(1).max(120),
        platform: z.nativeEnum(AppPlatform),
      }),
    )
    .mutation(({ ctx, input }) =>
      createProjectApp(input.projectId, ctx.tenant!.companyId, {
        name: input.name,
        platform: input.platform,
      }).catch(mapServiceError),
    ),

  setStatus: writerGate
    .input(z.object({ id: z.string(), status: z.nativeEnum(ProjectAppStatus) }))
    .mutation(({ ctx, input }) =>
      setProjectAppStatus(input.id, ctx.tenant!.companyId, input.status).catch(mapServiceError),
    ),

  regenerateToken: writerGate
    .input(z.object({ id: z.string() }))
    .mutation(({ ctx, input }) =>
      regenerateShareToken(input.id, ctx.tenant!.companyId).catch(mapServiceError),
    ),

  setStoreUrl: writerGate
    .input(
      z.object({
        id: z.string(),
        storeUrl: z.string().url().max(500).startsWith("https://").nullable(),
      }),
    )
    .mutation(({ ctx, input }) =>
      setStoreUrl(input.id, ctx.tenant!.companyId, input.storeUrl).catch(mapServiceError),
    ),

  delete: roleProcedure([Role.COMPANY_ADMIN, Role.MANAGER])
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      await deleteProjectApp(input.id, ctx.tenant!.companyId).catch(mapServiceError);
      return { ok: true as const };
    }),

  // -------- Public intake (token-addressed) --------

  publicGet: publicProcedure
    .input(z.object({ token: z.string().min(1) }))
    .query(async ({ input }) => {
      const app = await getProjectAppByToken(input.token);
      if (!app) throw new TRPCError({ code: "NOT_FOUND", message: "Invalid or expired link" });
      return app;
    }),

  publicSubmit: publicProcedure
    // The record shape is validated field-by-field in sanitizeSubmission —
    // zod here just bounds the payload so nothing absurd reaches it.
    .input(
      z.object({
        token: z.string().min(1),
        data: z.record(
          z.string().max(64),
          z.union([z.string().max(8000), z.array(z.string().max(300)).max(40)]),
        ),
      }),
    )
    .mutation(({ input }) => submitIntakeByToken(input.token, input.data).catch(mapServiceError)),
});
