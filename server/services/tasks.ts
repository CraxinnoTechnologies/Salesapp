import "server-only";

import { db } from "@/lib/db";
import { logActivity } from "@/server/services/activity";
import { TaskStatus } from "@prisma/client";

export type TaskInput = {
  title: string;
  description?: string;
  status?: TaskStatus;
  dueDate?: Date | null;
  milestoneId?: string | null;
  assigneeId?: string | null;
};

async function assertProjectInTenant(projectId: string, companyId: string) {
  const project = await db.$raw.project.findFirst({
    where: { id: projectId, companyId },
    select: { id: true },
  });
  if (!project) throw new Error("Project not found in tenant");
}

export async function listTasks(
  projectId: string,
  companyId: string,
  filter?: { status?: TaskStatus; milestoneId?: string; assigneeId?: string },
) {
  await assertProjectInTenant(projectId, companyId);
  return db.$raw.projectTask.findMany({
    where: {
      projectId,
      status: filter?.status,
      milestoneId: filter?.milestoneId,
      assigneeId: filter?.assigneeId,
    },
    orderBy: [{ status: "asc" }, { dueDate: "asc" }],
    select: {
      id: true,
      title: true,
      description: true,
      status: true,
      dueDate: true,
      completedAt: true,
      assigneeId: true,
      milestoneId: true,
      createdAt: true,
    },
  });
}

export async function createTask(
  projectId: string,
  companyId: string,
  input: TaskInput,
  actorUserId: string,
) {
  await assertProjectInTenant(projectId, companyId);

  if (input.milestoneId) {
    const m = await db.$raw.milestone.findFirst({
      where: { id: input.milestoneId, projectId },
      select: { id: true },
    });
    if (!m) throw new Error("Milestone not in project");
  }
  if (input.assigneeId) {
    const u = await db.$raw.user.findFirst({
      where: { id: input.assigneeId, companyId },
      select: { id: true },
    });
    if (!u) throw new Error("Assignee not in tenant");
  }

  const task = await db.$raw.projectTask.create({
    data: {
      projectId,
      title: input.title.trim(),
      description: input.description?.trim() || null,
      status: input.status ?? TaskStatus.TODO,
      dueDate: input.dueDate ?? null,
      milestoneId: input.milestoneId || null,
      assigneeId: input.assigneeId || null,
    },
  });
  await logActivity({
    userId: actorUserId,
    entityType: "Project",
    entityId: projectId,
    action: "updated",
    metadata: { taskAdded: task.title },
  });
  return task;
}

export async function updateTask(
  taskId: string,
  companyId: string,
  input: Partial<TaskInput>,
  actorUserId: string,
) {
  const existing = await db.$raw.projectTask.findUnique({
    where: { id: taskId },
    include: { project: { select: { companyId: true, id: true } } },
  });
  if (!existing || existing.project.companyId !== companyId) {
    throw new Error("Task not found in tenant");
  }

  // Stamp/clear completedAt based on the incoming status. `undefined` means
  // "no status change, leave column alone".
  let completedAt: Date | null | undefined;
  if (input.status === TaskStatus.DONE) {
    completedAt = existing.completedAt ?? new Date();
  } else if (input.status !== undefined) {
    completedAt = null;
  } else {
    completedAt = undefined;
  }

  const task = await db.$raw.projectTask.update({
    where: { id: taskId },
    data: {
      title: input.title?.trim(),
      description:
        input.description !== undefined ? input.description?.trim() || null : undefined,
      status: input.status,
      dueDate: input.dueDate,
      milestoneId: input.milestoneId,
      assigneeId: input.assigneeId,
      completedAt,
    },
  });
  await logActivity({
    userId: actorUserId,
    entityType: "Project",
    entityId: existing.project.id,
    action: "updated",
    metadata: { taskUpdated: task.title, status: task.status },
  });
  return task;
}

export async function deleteTask(taskId: string, companyId: string, actorUserId: string): Promise<void> {
  const existing = await db.$raw.projectTask.findUnique({
    where: { id: taskId },
    include: { project: { select: { companyId: true, id: true } } },
  });
  if (!existing || existing.project.companyId !== companyId) {
    throw new Error("Task not found in tenant");
  }
  await db.$raw.projectTask.delete({ where: { id: taskId } });
  await logActivity({
    userId: actorUserId,
    entityType: "Project",
    entityId: existing.project.id,
    action: "updated",
    metadata: { taskDeleted: existing.title },
  });
}
