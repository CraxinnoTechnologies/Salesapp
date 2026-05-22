// Activity log writer. Domain mutations call logActivity from within their
// transaction (or right after) so the timeline reflects what actually
// happened. Cheap to fire — no aggregation, no joins.
//
// Use the same tenant context as the calling mutation: this goes through `db`
// (the extended client) so companyId auto-injects, and the call throws if no
// tenant context is set. Cross-tenant writes (e.g. SuperAdmin) should not log
// to the per-tenant Activity table — use a separate audit channel later.

import "server-only";

import { Prisma, db, tenantData } from "@/lib/db";

export type ActivityAction =
  | "created"
  | "updated"
  | "deleted"
  | "status_changed"
  | "assigned"
  | "unassigned"
  | "won"
  | "lost"
  | "invited"
  | "invite_accepted"
  | "invite_revoked"
  | "role_changed";

export type LogActivityInput = {
  userId: string;
  entityType: "Lead" | "Contact" | "Quote" | "Invoice" | "Project" | "User" | "Invitation";
  entityId: string;
  action: ActivityAction;
  metadata?: Record<string, unknown>;
};

export async function logActivity(input: LogActivityInput): Promise<void> {
  await db.activity.create({
    data: tenantData<Prisma.ActivityUncheckedCreateInput>({
      userId: input.userId,
      entityType: input.entityType,
      entityId: input.entityId,
      action: input.action,
      metadata: (input.metadata ?? undefined) as Prisma.InputJsonValue | undefined,
    }),
  });
}

export async function listActivityForEntity(
  entityType: LogActivityInput["entityType"],
  entityId: string,
  limit = 50,
) {
  return db.activity.findMany({
    where: { entityType, entityId },
    orderBy: { createdAt: "desc" },
    take: limit,
    include: {
      user: { select: { id: true, name: true, email: true } },
    },
  });
}
