import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { roleProcedure, router } from "@/server/trpc";
import {
  deleteFile,
  getFileDownloadUrl,
  listFiles,
  prepareUpload,
  recordUpload,
} from "@/server/services/projectFiles";
import { Role } from "@prisma/client";

const writerGate = roleProcedure([Role.COMPANY_ADMIN, Role.MANAGER, Role.TEAM_MEMBER]);

export const projectFilesRouter = router({
  list: roleProcedure([Role.COMPANY_ADMIN, Role.MANAGER, Role.TEAM_MEMBER, Role.SALES_REP, Role.CLIENT])
    .input(z.object({ projectId: z.string() }))
    .query(({ ctx, input }) =>
      listFiles(input.projectId, ctx.tenant!.companyId, {
        clientUserId: ctx.session!.user.roles.includes(Role.CLIENT)
          ? ctx.session!.user.id
          : undefined,
      }).catch(() => {
        // Project not in tenant, or not owned by this CLIENT → 404, not 500.
        throw new TRPCError({ code: "NOT_FOUND", message: "Project not found" });
      }),
    ),

  prepareUpload: writerGate
    .input(
      z.object({
        projectId: z.string(),
        filename: z.string().min(1).max(255),
        mimeType: z.string().min(1).max(120),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const result = await prepareUpload({
        projectId: input.projectId,
        companyId: ctx.tenant!.companyId,
        filename: input.filename,
        mimeType: input.mimeType,
      });
      if (!result) {
        throw new TRPCError({
          code: "PRECONDITION_FAILED",
          message: "File storage isn't configured for this workspace yet.",
        });
      }
      return result;
    }),

  recordUpload: writerGate
    .input(
      z.object({
        projectId: z.string(),
        name: z.string().min(1).max(255),
        r2Key: z.string().min(1),
        size: z.number().int().positive(),
        mimeType: z.string().min(1),
        visibleToClient: z.boolean().optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      recordUpload(
        {
          projectId: input.projectId,
          companyId: ctx.tenant!.companyId,
          uploadedById: ctx.session!.user.id,
          name: input.name,
          r2Key: input.r2Key,
          size: input.size,
          mimeType: input.mimeType,
          visibleToClient: input.visibleToClient,
        },
        ctx.session!.user.id,
      ),
    ),

  downloadUrl: roleProcedure([Role.COMPANY_ADMIN, Role.MANAGER, Role.TEAM_MEMBER, Role.SALES_REP, Role.CLIENT])
    .input(z.object({ fileId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const url = await getFileDownloadUrl(input.fileId, ctx.tenant!.companyId, {
        clientUserId: ctx.session!.user.roles.includes(Role.CLIENT)
          ? ctx.session!.user.id
          : undefined,
      });
      if (!url) {
        throw new TRPCError({ code: "NOT_FOUND", message: "File not available" });
      }
      return { url };
    }),

  delete: writerGate.input(z.object({ id: z.string() })).mutation(async ({ ctx, input }) => {
    await deleteFile(input.id, ctx.tenant!.companyId, ctx.session!.user.id);
    return { ok: true as const };
  }),
});
