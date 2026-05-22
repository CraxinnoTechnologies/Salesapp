// Public invitation endpoints. The invitee has no session yet, so these are
// `publicProcedure`. Token uniqueness + expiry are the only auth gates.

import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { publicProcedure, router } from "@/server/trpc";
import {
  TeamServiceError,
  acceptInvitation,
  getInvitationByToken,
} from "@/server/services/team";

export const invitationsRouter = router({
  // Lookup for the accept-invite page to render context (company name etc.).
  preview: publicProcedure
    .input(z.object({ token: z.string().min(10) }))
    .query(async ({ input }) => {
      const invite = await getInvitationByToken(input.token);
      if (!invite) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Invitation not found" });
      }
      if (invite.acceptedAt) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Invitation already used" });
      }
      if (invite.expiresAt < new Date()) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Invitation expired" });
      }
      return invite;
    }),

  accept: publicProcedure
    .input(
      z.object({
        token: z.string().min(10),
        name: z.string().min(1),
        password: z.string().min(10),
      }),
    )
    .mutation(async ({ input }) => {
      try {
        return await acceptInvitation(input);
      } catch (err) {
        if (err instanceof TeamServiceError) {
          const map = {
            EMAIL_TAKEN: "CONFLICT",
            ALREADY_INVITED: "CONFLICT",
            INVITATION_INVALID: "NOT_FOUND",
            INVITATION_EXPIRED: "BAD_REQUEST",
            INVITATION_USED: "BAD_REQUEST",
            PASSWORD_TOO_SHORT: "BAD_REQUEST",
          } as const;
          throw new TRPCError({ code: map[err.code], message: err.message });
        }
        throw err;
      }
    }),
});
