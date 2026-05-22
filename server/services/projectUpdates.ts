import "server-only";

import { db } from "@/lib/db";
import { logActivity } from "@/server/services/activity";

export type ProjectUpdateInput = {
  title: string;
  body: string;
  visibleToClient?: boolean;
};

async function assertProjectInTenant(projectId: string, companyId: string) {
  const project = await db.$raw.project.findFirst({
    where: { id: projectId, companyId },
    select: { id: true },
  });
  if (!project) throw new Error("Project not found in tenant");
}

export async function listUpdates(
  projectId: string,
  companyId: string,
  opts?: { clientOnly?: boolean },
) {
  await assertProjectInTenant(projectId, companyId);
  return db.$raw.projectUpdate.findMany({
    where: { projectId, visibleToClient: opts?.clientOnly ? true : undefined },
    orderBy: { postedAt: "desc" },
    include: { author: { select: { id: true, name: true, email: true } } },
  });
}

export async function createUpdate(
  projectId: string,
  companyId: string,
  authorId: string,
  input: ProjectUpdateInput,
  actorUserId: string,
) {
  await assertProjectInTenant(projectId, companyId);
  const update = await db.$raw.projectUpdate.create({
    data: {
      projectId,
      authorId,
      title: input.title.trim(),
      body: input.body.trim(),
      visibleToClient: input.visibleToClient ?? false,
    },
  });
  await logActivity({
    userId: actorUserId,
    entityType: "Project",
    entityId: projectId,
    action: "updated",
    metadata: { updatePosted: update.title, visibleToClient: update.visibleToClient },
  });
  return update;
}

export async function deleteUpdate(updateId: string, companyId: string, actorUserId: string) {
  const existing = await db.$raw.projectUpdate.findUnique({
    where: { id: updateId },
    include: { project: { select: { id: true, companyId: true } } },
  });
  if (!existing || existing.project.companyId !== companyId) {
    throw new Error("Update not found in tenant");
  }
  await db.$raw.projectUpdate.delete({ where: { id: updateId } });
  await logActivity({
    userId: actorUserId,
    entityType: "Project",
    entityId: existing.project.id,
    action: "updated",
    metadata: { updateDeleted: existing.title },
  });
}
