import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { getOwnProfile, updateOwnName } from "@/server/services/profile";
import { protectedProcedure, router } from "@/server/trpc";

export const profileRouter = router({
  me: protectedProcedure.query(async ({ ctx }) => {
    const profile = await getOwnProfile(ctx.session.user.id);
    if (!profile) {
      throw new TRPCError({ code: "NOT_FOUND", message: "Profile not found" });
    }
    return profile;
  }),

  updateName: protectedProcedure
    .input(z.object({ name: z.string().trim().min(1, "Name is required").max(100) }))
    .mutation(({ ctx, input }) => updateOwnName(ctx.session.user.id, input.name)),
});
