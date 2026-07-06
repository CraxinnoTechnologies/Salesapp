import "server-only";

import { Prisma, db, getTenantContext, tenantData } from "@/lib/db";
import { logActivity } from "@/server/services/activity";
import { ProjectStatus, Role } from "@prisma/client";

export type ProjectInput = {
  name: string;
  contactId: string;
  description?: string;
  status?: ProjectStatus;
  startDate?: Date | null;
  deliveryDate?: Date | null;
  quoteId?: string | null;
};

export type ProjectScope =
  | { kind: "all" } // Admin / Manager / SuperAdmin
  | { kind: "assigned"; userId: string } // TeamMember / SalesRep
  | { kind: "client"; userId: string }; // Client portal

export function projectScopeForRoles(userId: string, roles: Role[]): ProjectScope {
  if (
    roles.includes(Role.SUPER_ADMIN) ||
    roles.includes(Role.COMPANY_ADMIN) ||
    roles.includes(Role.MANAGER)
  ) {
    return { kind: "all" };
  }
  if (roles.includes(Role.CLIENT)) {
    return { kind: "client", userId };
  }
  // SalesRep and TeamMember see only projects they're a ProjectMember of.
  return { kind: "assigned", userId };
}

function tenantId(): string {
  const ctx = getTenantContext();
  if (ctx.kind !== "tenant") throw new Error("projects service requires tenant context");
  return ctx.companyId;
}

function scopeWhere(scope: ProjectScope): Prisma.ProjectWhereInput {
  switch (scope.kind) {
    case "all":
      return {};
    case "assigned":
      return { members: { some: { userId: scope.userId } } };
    case "client":
      // Client sees their own projects — joined via Contact.clientUserId.
      return { contact: { clientUserId: scope.userId } };
  }
}

export async function listProjects(scope: ProjectScope, filter?: { status?: ProjectStatus }) {
  return db.project.findMany({
    where: { ...scopeWhere(scope), status: filter?.status },
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      name: true,
      status: true,
      startDate: true,
      deliveryDate: true,
      createdAt: true,
      updatedAt: true,
      contact: { select: { id: true, name: true, organization: true } },
      _count: { select: { milestones: true, tasks: true, members: true } },
    },
  });
}

export async function getProject(id: string, scope: ProjectScope) {
  // `relationLoadStrategy: "join"` collapses the include + _count subqueries
  // into a SINGLE SQL statement with LATERAL JOINs (Prisma 5.7+, Postgres
  // only). Without it, this issues ~10 round-trips per call (contact, quote,
  // members, users, milestones, plus 4 _count subqueries) which is brutal
  // against a remote DB — measured ~900ms steady-state. With it, one
  // round-trip, ~120ms.
  const project = await db.project.findFirst({
    where: { id, ...scopeWhere(scope) },
    relationLoadStrategy: "join",
    include: {
      contact: true,
      quote: { select: { id: true, quoteNumber: true, status: true, total: true, currency: true } },
      members: {
        include: {
          user: { select: { id: true, name: true, email: true, roles: true } },
        },
      },
      milestones: { orderBy: { order: "asc" } },
      linkedQuotes: {
        orderBy: { createdAt: "asc" },
        select: { id: true, quoteNumber: true, status: true, total: true, currency: true },
      },
      linkedInvoices: {
        orderBy: { createdAt: "asc" },
        select: { id: true, invoiceNumber: true, status: true, total: true, currency: true },
      },
      _count: { select: { tasks: true, updates: true, files: true, credentials: true, apps: true, discussion: true } },
    },
  });
  return project ?? null;
}

export async function createProject(input: ProjectInput, actorUserId: string) {
  const companyId = tenantId();

  // Verify contact + quote belong to this tenant.
  const contact = await db.$raw.contact.findFirst({
    where: { id: input.contactId, companyId },
    select: { id: true },
  });
  if (!contact) throw new Error("Contact not in tenant");

  if (input.quoteId) {
    const quote = await db.$raw.quote.findFirst({
      where: { id: input.quoteId, companyId },
      select: { id: true },
    });
    if (!quote) throw new Error("Quote not in tenant");
  }

  const project = await db.project.create({
    data: tenantData<Prisma.ProjectUncheckedCreateInput>({
      name: input.name.trim(),
      contactId: input.contactId,
      description: input.description?.trim() || null,
      status: input.status ?? ProjectStatus.ACTIVE,
      startDate: input.startDate ?? null,
      deliveryDate: input.deliveryDate ?? null,
      quoteId: input.quoteId || null,
      // The creator is added as the first member.
      members: { create: { userId: actorUserId, role: "Lead" } },
    }),
  });

  // Back-link the origin quote so it appears in linkedQuotes and counts
  // toward the project budget alongside later change-request quotes.
  if (input.quoteId) {
    await db.$raw.quote.update({
      where: { id: input.quoteId },
      data: { projectId: project.id },
    });
  }

  await logActivity({
    userId: actorUserId,
    entityType: "Project",
    entityId: project.id,
    action: "created",
    metadata: { name: project.name },
  });
  return project;
}

export async function updateProject(
  id: string,
  input: Partial<ProjectInput>,
  actorUserId: string,
) {
  const project = await db.project.update({
    where: { id },
    data: {
      name: input.name?.trim(),
      description: input.description !== undefined ? input.description?.trim() || null : undefined,
      status: input.status,
      startDate: input.startDate,
      deliveryDate: input.deliveryDate,
    },
  });
  await logActivity({
    userId: actorUserId,
    entityType: "Project",
    entityId: project.id,
    action: "updated",
  });
  return project;
}

export async function addMember(projectId: string, userId: string, role: string | null, actorUserId: string) {
  const companyId = tenantId();
  // Both the project AND the user must belong to the current tenant. These use
  // db.$raw (the tenant extension can't scope ProjectMember, which has no
  // companyId of its own), so the ownership checks are the only isolation.
  const project = await db.$raw.project.findFirst({
    where: { id: projectId, companyId },
    select: { id: true },
  });
  if (!project) throw new Error("Project not in tenant");
  const user = await db.$raw.user.findFirst({
    where: { id: userId, companyId },
    select: { id: true },
  });
  if (!user) throw new Error("User not in tenant");

  await db.$raw.projectMember.upsert({
    where: { projectId_userId: { projectId, userId } },
    create: { projectId, userId, role: role || null },
    update: { role: role || null },
  });

  await logActivity({
    userId: actorUserId,
    entityType: "Project",
    entityId: projectId,
    action: "assigned",
    metadata: { userId, role },
  });
}

export async function removeMember(projectId: string, userId: string, actorUserId: string) {
  const companyId = tenantId();
  // Confirm the project is in this tenant before touching its membership —
  // db.$raw bypasses the tenant extension.
  const project = await db.$raw.project.findFirst({
    where: { id: projectId, companyId },
    select: { id: true },
  });
  if (!project) throw new Error("Project not in tenant");

  await db.$raw.projectMember.deleteMany({
    where: { projectId, userId },
  });
  await logActivity({
    userId: actorUserId,
    entityType: "Project",
    entityId: projectId,
    action: "unassigned",
    metadata: { userId },
  });
}
