import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { roleProcedure, router } from "@/server/trpc";
import {
  CredentialServiceError,
  addCredential,
  deleteCredential,
  listAccessLog,
  listCredentials,
  revealCredential,
  updateCredential,
} from "@/server/services/credentials";
import { Role } from "@prisma/client";

const writerGate = roleProcedure([Role.COMPANY_ADMIN, Role.MANAGER, Role.TEAM_MEMBER]);

function mapErr(err: unknown): never {
  if (err instanceof CredentialServiceError) {
    const map = {
      PROJECT_NOT_IN_TENANT: "NOT_FOUND",
      CREDENTIAL_NOT_FOUND: "NOT_FOUND",
      TWO_FA_REQUIRED: "FORBIDDEN",
      TWO_FA_NOT_ENROLLED: "FORBIDDEN",
      INVALID_INPUT: "BAD_REQUEST",
    } as const;
    throw new TRPCError({ code: map[err.code], message: err.message });
  }
  throw err;
}

export const credentialsRouter = router({
  list: roleProcedure([Role.COMPANY_ADMIN, Role.MANAGER, Role.TEAM_MEMBER])
    .input(z.object({ projectId: z.string() }))
    .query(({ ctx, input }) => listCredentials(input.projectId, ctx.tenant!.companyId)),

  add: writerGate
    .input(
      z.object({
        projectId: z.string(),
        label: z.string().min(1).max(120),
        type: z.string().min(1).max(40),
        value: z.string().min(1),
        notes: z.string().max(2000).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      try {
        return await addCredential(
          {
            projectId: input.projectId,
            label: input.label,
            type: input.type,
            value: input.value,
            notes: input.notes,
            addedById: ctx.session!.user.id,
          },
          ctx.tenant!.companyId,
        );
      } catch (err) {
        mapErr(err);
      }
    }),

  reveal: roleProcedure([Role.COMPANY_ADMIN, Role.MANAGER, Role.TEAM_MEMBER])
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      try {
        return await revealCredential(input.id, ctx.tenant!.companyId, {
          userId: ctx.session!.user.id,
          ipAddress: ctx.headers.get("x-forwarded-for") ?? null,
          userAgent: ctx.headers.get("user-agent") ?? null,
        });
      } catch (err) {
        mapErr(err);
      }
    }),

  update: writerGate
    .input(
      z.object({
        id: z.string(),
        patch: z.object({
          label: z.string().optional(),
          type: z.string().optional(),
          value: z.string().optional(),
          notes: z.string().optional(),
        }),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      try {
        await updateCredential(input.id, ctx.tenant!.companyId, input.patch);
        return { ok: true as const };
      } catch (err) {
        mapErr(err);
      }
    }),

  delete: writerGate.input(z.object({ id: z.string() })).mutation(async ({ ctx, input }) => {
    try {
      await deleteCredential(input.id, ctx.tenant!.companyId);
      return { ok: true as const };
    } catch (err) {
      mapErr(err);
    }
  }),

  accessLog: roleProcedure([Role.COMPANY_ADMIN, Role.MANAGER, Role.TEAM_MEMBER])
    .input(z.object({ id: z.string() }))
    .query(async ({ ctx, input }) => {
      try {
        return await listAccessLog(input.id, ctx.tenant!.companyId);
      } catch (err) {
        mapErr(err);
      }
    }),
});
