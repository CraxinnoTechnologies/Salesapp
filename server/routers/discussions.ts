import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { roleProcedure, router } from "@/server/trpc";
import {
  deleteDiscussionEntry,
  DiscussionServiceError,
  listDiscussion,
} from "@/server/services/discussions";
import { askProjectQuestion, AssistantServiceError } from "@/server/services/assistant";
import { Role } from "@prisma/client";

// Entry creation happens in a server action (files can't ride superjson) —
// same split as attachments. List/delete/ask go through tRPC.

const readerGate = roleProcedure([Role.COMPANY_ADMIN, Role.MANAGER, Role.TEAM_MEMBER, Role.SALES_REP]);
const writerGate = roleProcedure([Role.COMPANY_ADMIN, Role.MANAGER, Role.TEAM_MEMBER]);

export const discussionsRouter = router({
  list: readerGate
    .input(z.object({ projectId: z.string() }))
    .query(({ ctx, input }) =>
      listDiscussion(input.projectId, ctx.tenant!.companyId).catch((err) => {
        if (err instanceof DiscussionServiceError) {
          throw new TRPCError({ code: "NOT_FOUND", message: err.message });
        }
        throw err;
      }),
    ),

  delete: writerGate
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      await deleteDiscussionEntry(input.id, ctx.tenant!.companyId).catch((err) => {
        if (err instanceof DiscussionServiceError) {
          throw new TRPCError({ code: "NOT_FOUND", message: err.message });
        }
        throw err;
      });
      return { ok: true as const };
    }),

  ask: readerGate
    .input(z.object({ projectId: z.string(), question: z.string().min(1).max(2000) }))
    .mutation(({ ctx, input }) =>
      askProjectQuestion(input.projectId, ctx.tenant!.companyId, input.question).catch((err) => {
        if (err instanceof AssistantServiceError) {
          throw new TRPCError({ code: "BAD_REQUEST", message: err.message });
        }
        if (err instanceof DiscussionServiceError) {
          throw new TRPCError({ code: "NOT_FOUND", message: err.message });
        }
        throw err;
      }),
    ),
});
