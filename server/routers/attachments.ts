import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { roleProcedure, router } from "@/server/trpc";
import {
  AttachmentServiceError,
  deleteAttachment,
  listAttachments,
} from "@/server/services/attachments";
import { Role } from "@prisma/client";

// Uploads don't come through tRPC — file bytes can't ride superjson, so the
// upload surface is the server action in components/attachments/actions.ts
// (the spec's designated non-tRPC exception for file uploads).

const parentSchema = z.union([
  z.object({ quoteId: z.string().min(1) }),
  z.object({ invoiceId: z.string().min(1) }),
]);

function mapServiceError(err: unknown): never {
  if (err instanceof AttachmentServiceError) {
    throw new TRPCError({
      code: err.code === "NOT_FOUND" ? "NOT_FOUND" : "BAD_REQUEST",
      message: err.message,
    });
  }
  throw err;
}

export const attachmentsRouter = router({
  list: roleProcedure([Role.COMPANY_ADMIN, Role.MANAGER, Role.SALES_REP, Role.TEAM_MEMBER])
    .input(parentSchema)
    .query(({ ctx, input }) => listAttachments(input, ctx.tenant!.companyId).catch(mapServiceError)),

  delete: roleProcedure([Role.COMPANY_ADMIN, Role.MANAGER, Role.SALES_REP])
    .input(z.object({ id: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      await deleteAttachment(input.id, ctx.tenant!.companyId, ctx.session!.user.id).catch(
        mapServiceError,
      );
      return { ok: true as const };
    }),
});
