import { z } from "zod";

import { router, staffProcedure } from "@/server/trpc";
import { listActivityForEntity } from "@/server/services/activity";

// Activity is tenant-scoped. Reading it from a Server Component directly would
// bypass `runWithTenantContext` and trip the Prisma extension's
// TenantContextError. Going through a tenant procedure here binds the context
// per request, which is what every other read in the app already does.
// staffProcedure (not companyProcedure) so CLIENT users can't read internal
// activity feeds for arbitrary leads/quotes/invoices by id.

const entityTypeEnum = z.enum([
  "Lead",
  "Contact",
  "Quote",
  "Invoice",
  "Project",
  "User",
  "Invitation",
]);

export const activityRouter = router({
  listForEntity: staffProcedure
    .input(
      z.object({
        entityType: entityTypeEnum,
        entityId: z.string(),
        limit: z.number().int().min(1).max(200).optional(),
      }),
    )
    .query(({ input }) =>
      listActivityForEntity(input.entityType, input.entityId, input.limit),
    ),
});
