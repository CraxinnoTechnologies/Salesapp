import "server-only";

import { Prisma, db, getTenantContext, tenantData } from "@/lib/db";
import { logActivity } from "@/server/services/activity";
import { LeadStatus, Role } from "@prisma/client";

export type LeadInput = {
  contactId?: string | null;
  source?: string;
  status?: LeadStatus;
  value?: string | null; // decimal-string-safe
  assignedToId?: string | null;
  notes?: string;
};

export type LeadFilter = {
  status?: LeadStatus;
  assignedToId?: string;
  contactId?: string;
  // SALES_REP scope-narrowing: only show leads assigned to me.
  ownAssignedTo?: string;
};

type RoleScope =
  | { kind: "all" } // Admin / Manager / SuperAdmin
  | { kind: "own"; userId: string } // SalesRep
  | { kind: "none" }; // TeamMember / Client — no lead access

export function leadScopeForRoles(userId: string, roles: Role[]): RoleScope {
  if (
    roles.includes(Role.SUPER_ADMIN) ||
    roles.includes(Role.COMPANY_ADMIN) ||
    roles.includes(Role.MANAGER)
  ) {
    return { kind: "all" };
  }
  if (roles.includes(Role.SALES_REP)) {
    return { kind: "own", userId };
  }
  return { kind: "none" };
}

export async function listLeads(filter: LeadFilter, scope: RoleScope) {
  if (scope.kind === "none") return [];

  const where: Prisma.LeadWhereInput = {};
  if (filter.status) where.status = filter.status;
  if (filter.contactId) where.contactId = filter.contactId;
  if (scope.kind === "own") {
    where.assignedToId = scope.userId;
  } else if (filter.assignedToId) {
    where.assignedToId = filter.assignedToId;
  }

  return db.lead.findMany({
    where,
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      status: true,
      value: true,
      source: true,
      notes: true,
      createdAt: true,
      updatedAt: true,
      closedAt: true,
      contact: { select: { id: true, name: true, organization: true } },
      assignedTo: { select: { id: true, name: true } },
    },
  });
}

export async function getLead(id: string, scope: RoleScope) {
  if (scope.kind === "none") return null;

  const lead = await db.lead.findUnique({
    where: { id },
    include: {
      contact: true,
      assignedTo: { select: { id: true, name: true, email: true } },
      quotes: {
        select: { id: true, quoteNumber: true, status: true, total: true, currency: true },
      },
    },
  });
  if (!lead) return null;
  if (scope.kind === "own" && lead.assignedToId !== scope.userId) return null;
  return lead;
}

function getTenantId(): string {
  const ctx = getTenantContext();
  if (ctx.kind !== "tenant") throw new Error("leads service requires tenant context");
  return ctx.companyId;
}

export async function createLead(input: LeadInput, actorUserId: string) {
  // companyId injected by the tenant extension on `db.lead.*`. But we also
  // verify contact and assignee belong to this tenant before assigning.
  const companyId = getTenantId();

  if (input.contactId) {
    const c = await db.$raw.contact.findFirst({
      where: { id: input.contactId, companyId },
      select: { id: true },
    });
    if (!c) throw new Error("Contact not in tenant");
  }
  if (input.assignedToId) {
    const u = await db.$raw.user.findFirst({
      where: { id: input.assignedToId, companyId },
      select: { id: true },
    });
    if (!u) throw new Error("Assignee not in tenant");
  }

  const lead = await db.lead.create({
    data: tenantData<Prisma.LeadUncheckedCreateInput>({
      contactId: input.contactId || null,
      source: input.source?.trim() || null,
      status: input.status ?? LeadStatus.NEW,
      value: input.value ? new Prisma.Decimal(input.value) : null,
      assignedToId: input.assignedToId || null,
      notes: input.notes?.trim() || null,
    }),
  });
  await logActivity({
    userId: actorUserId,
    entityType: "Lead",
    entityId: lead.id,
    action: "created",
    metadata: { status: lead.status },
  });
  return lead;
}

export async function updateLead(id: string, input: LeadInput, actorUserId: string) {
  const existing = await db.lead.findUnique({ where: { id } });
  if (!existing) throw new Error("Lead not found");

  const data: Prisma.LeadUpdateInput = {};
  if (input.contactId !== undefined) {
    data.contact = input.contactId ? { connect: { id: input.contactId } } : { disconnect: true };
  }
  if (input.source !== undefined) data.source = input.source?.trim() || null;
  if (input.status !== undefined) data.status = input.status;
  if (input.value !== undefined) {
    data.value = input.value ? new Prisma.Decimal(input.value) : null;
  }
  if (input.assignedToId !== undefined) {
    data.assignedTo = input.assignedToId
      ? { connect: { id: input.assignedToId } }
      : { disconnect: true };
  }
  if (input.notes !== undefined) data.notes = input.notes?.trim() || null;

  const lead = await db.lead.update({ where: { id }, data });

  // Targeted activity entries for important transitions.
  if (input.status && input.status !== existing.status) {
    const action =
      input.status === LeadStatus.WON
        ? "won"
        : input.status === LeadStatus.LOST
          ? "lost"
          : "status_changed";
    await logActivity({
      userId: actorUserId,
      entityType: "Lead",
      entityId: lead.id,
      action,
      metadata: { from: existing.status, to: input.status },
    });
    if (input.status === LeadStatus.WON || input.status === LeadStatus.LOST) {
      await db.lead.update({ where: { id }, data: { closedAt: new Date() } });
    }
  } else if (
    input.assignedToId !== undefined &&
    input.assignedToId !== existing.assignedToId
  ) {
    await logActivity({
      userId: actorUserId,
      entityType: "Lead",
      entityId: lead.id,
      action: input.assignedToId ? "assigned" : "unassigned",
      metadata: { to: input.assignedToId },
    });
  } else {
    await logActivity({
      userId: actorUserId,
      entityType: "Lead",
      entityId: lead.id,
      action: "updated",
    });
  }

  return lead;
}

export async function updateLeadStatus(id: string, status: LeadStatus, actorUserId: string) {
  return updateLead(id, { status }, actorUserId);
}

export async function deleteLead(id: string, actorUserId: string) {
  await db.lead.delete({ where: { id } });
  await logActivity({
    userId: actorUserId,
    entityType: "Lead",
    entityId: id,
    action: "deleted",
  });
}
