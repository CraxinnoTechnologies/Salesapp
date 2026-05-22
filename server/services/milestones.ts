import "server-only";

import { db } from "@/lib/db";
import { logActivity } from "@/server/services/activity";
import { MilestoneStatus } from "@prisma/client";

export type MilestoneInput = {
  title: string;
  description?: string;
  dueDate?: Date | null;
  status?: MilestoneStatus;
};

// Milestones aren't tenant-scoped directly — they're scoped via Project.
// Use $raw and verify the project belongs to this tenant before touching.

async function assertProjectInTenant(projectId: string, companyId: string): Promise<void> {
  const project = await db.$raw.project.findFirst({
    where: { id: projectId, companyId },
    select: { id: true },
  });
  if (!project) throw new Error("Project not found in tenant");
}

export async function listMilestones(projectId: string, companyId: string) {
  await assertProjectInTenant(projectId, companyId);
  return db.$raw.milestone.findMany({
    where: { projectId },
    orderBy: { order: "asc" },
    select: {
      id: true,
      title: true,
      description: true,
      dueDate: true,
      completedAt: true,
      status: true,
      order: true,
      _count: { select: { tasks: true } },
      invoice: { select: { id: true, invoiceNumber: true, status: true } },
    },
  });
}

export async function createMilestone(
  projectId: string,
  companyId: string,
  input: MilestoneInput,
  actorUserId: string,
) {
  await assertProjectInTenant(projectId, companyId);
  const maxOrder = await db.$raw.milestone.aggregate({
    where: { projectId },
    _max: { order: true },
  });
  const milestone = await db.$raw.milestone.create({
    data: {
      projectId,
      title: input.title.trim(),
      description: input.description?.trim() || null,
      dueDate: input.dueDate ?? null,
      status: input.status ?? MilestoneStatus.PENDING,
      order: (maxOrder._max.order ?? -1) + 1,
    },
  });
  await logActivity({
    userId: actorUserId,
    entityType: "Project",
    entityId: projectId,
    action: "updated",
    metadata: { milestoneAdded: milestone.title },
  });
  return milestone;
}

export async function updateMilestone(
  milestoneId: string,
  companyId: string,
  input: Partial<MilestoneInput>,
  actorUserId: string,
) {
  const existing = await db.$raw.milestone.findUnique({
    where: { id: milestoneId },
    include: { project: { select: { companyId: true, id: true } } },
  });
  if (!existing || existing.project.companyId !== companyId) {
    throw new Error("Milestone not found in tenant");
  }

  // Stamp/clear completedAt based on the incoming status. `undefined` means
  // "no status change, leave column alone".
  let completedAt: Date | null | undefined;
  if (input.status === MilestoneStatus.COMPLETED) {
    completedAt = existing.completedAt ?? new Date();
  } else if (input.status !== undefined) {
    completedAt = null;
  } else {
    completedAt = undefined;
  }

  const milestone = await db.$raw.milestone.update({
    where: { id: milestoneId },
    data: {
      title: input.title?.trim(),
      description:
        input.description !== undefined ? input.description?.trim() || null : undefined,
      dueDate: input.dueDate,
      status: input.status,
      completedAt,
    },
  });
  await logActivity({
    userId: actorUserId,
    entityType: "Project",
    entityId: existing.project.id,
    action: "updated",
    metadata: { milestoneUpdated: milestone.title, status: milestone.status },
  });
  return milestone;
}

export async function deleteMilestone(
  milestoneId: string,
  companyId: string,
  actorUserId: string,
): Promise<void> {
  const existing = await db.$raw.milestone.findUnique({
    where: { id: milestoneId },
    include: { project: { select: { companyId: true, id: true } } },
  });
  if (!existing || existing.project.companyId !== companyId) {
    throw new Error("Milestone not found in tenant");
  }
  await db.$raw.milestone.delete({ where: { id: milestoneId } });
  await logActivity({
    userId: actorUserId,
    entityType: "Project",
    entityId: existing.project.id,
    action: "updated",
    metadata: { milestoneDeleted: existing.title },
  });
}
