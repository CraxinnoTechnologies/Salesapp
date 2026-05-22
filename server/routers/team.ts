import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { companyProcedure, roleProcedure, router } from "@/server/trpc";
import {
  TeamServiceError,
  createInvitation,
  listMembers,
  listTeam,
  revokeInvitation,
} from "@/server/services/team";
import { Role } from "@prisma/client";

const adminGate = roleProcedure([Role.COMPANY_ADMIN]);

const inviteSchema = z.object({
  email: z.string().email(),
  name: z.string().optional(),
  roles: z.array(z.nativeEnum(Role)).min(1),
});

function mapTeamError(err: unknown): never {
  if (err instanceof TeamServiceError) {
    const map: Record<TeamServiceError["code"], TRPCError["code"]> = {
      EMAIL_TAKEN: "CONFLICT",
      ALREADY_INVITED: "CONFLICT",
      INVITATION_INVALID: "BAD_REQUEST",
      INVITATION_EXPIRED: "BAD_REQUEST",
      INVITATION_USED: "BAD_REQUEST",
      PASSWORD_TOO_SHORT: "BAD_REQUEST",
    };
    throw new TRPCError({ code: map[err.code], message: err.message });
  }
  throw err;
}

export const teamRouter = router({
  list: adminGate.query(() => listTeam()),

  listMembers: companyProcedure.query(() => listMembers()),

  invite: adminGate
    .input(inviteSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        return await createInvitation({
          email: input.email,
          name: input.name,
          roles: input.roles,
          invitedById: ctx.session!.user.id,
        });
      } catch (err) {
        mapTeamError(err);
      }
    }),

  revoke: adminGate
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      try {
        await revokeInvitation(input.id, ctx.session!.user.id);
        return { ok: true as const };
      } catch (err) {
        mapTeamError(err);
      }
    }),
});
