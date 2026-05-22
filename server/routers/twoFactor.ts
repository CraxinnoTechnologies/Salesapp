import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { protectedProcedure, router } from "@/server/trpc";
import {
  TwoFactorError,
  beginEnrollment,
  confirmEnrollment,
  disable,
  getStatus,
  grant,
} from "@/server/services/twoFactor";

function mapErr(err: unknown): never {
  if (err instanceof TwoFactorError) {
    const map = {
      NOT_ENROLLED: "PRECONDITION_FAILED",
      BAD_CODE: "BAD_REQUEST",
      ALREADY_ENROLLED: "CONFLICT",
    } as const;
    throw new TRPCError({ code: map[err.code], message: err.message });
  }
  throw err;
}

export const twoFactorRouter = router({
  status: protectedProcedure.query(({ ctx }) => getStatus(ctx.session!.user.id)),

  begin: protectedProcedure.mutation(async ({ ctx }) => {
    try {
      return await beginEnrollment(ctx.session!.user.id);
    } catch (err) {
      mapErr(err);
    }
  }),

  confirm: protectedProcedure
    .input(z.object({ code: z.string().min(6).max(8) }))
    .mutation(async ({ ctx, input }) => {
      try {
        await confirmEnrollment(ctx.session!.user.id, input.code);
        return { ok: true as const };
      } catch (err) {
        mapErr(err);
      }
    }),

  grant: protectedProcedure
    .input(z.object({ code: z.string().min(6).max(8) }))
    .mutation(async ({ ctx, input }) => {
      try {
        await grant(ctx.session!.user.id, input.code);
        return { ok: true as const };
      } catch (err) {
        mapErr(err);
      }
    }),

  disable: protectedProcedure.mutation(async ({ ctx }) => {
    await disable(ctx.session!.user.id);
    return { ok: true as const };
  }),
});
