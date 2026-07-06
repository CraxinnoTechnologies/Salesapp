import "server-only";

import { db } from "@/lib/db";
import { buildStorageKey, deleteObject, getObject, putObject } from "@/lib/storage/files";
import { logActivity } from "@/server/services/activity";

const MAX_FILE_BYTES = 20 * 1024 * 1024;

export type ProjectUpdateInput = {
  title: string;
  body: string;
  visibleToClient?: boolean;
  url?: string | null;
  file?: { name: string; mimeType: string; bytes: Buffer } | null;
};

async function assertProjectInTenant(
  projectId: string,
  companyId: string,
  clientUserId?: string,
) {
  const project = await db.$raw.project.findFirst({
    where: {
      id: projectId,
      companyId,
      // A CLIENT caller may only touch projects linked to their own account.
      ...(clientUserId ? { contact: { clientUserId } } : {}),
    },
    select: { id: true },
  });
  if (!project) throw new Error("Project not found in tenant");
}

export async function listUpdates(
  projectId: string,
  companyId: string,
  opts?: { clientUserId?: string },
) {
  await assertProjectInTenant(projectId, companyId, opts?.clientUserId);
  return db.$raw.projectUpdate.findMany({
    where: { projectId, visibleToClient: opts?.clientUserId ? true : undefined },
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

  let fileFields: { fileName: string; fileKey: string; fileSize: number; fileMime: string } | null =
    null;
  if (input.file && input.file.bytes.length > 0) {
    if (input.file.bytes.length > MAX_FILE_BYTES) {
      throw new Error("Files can be at most 20 MB");
    }
    const key = buildStorageKey({
      companyId,
      scope: `projects/${projectId}/updates`,
      filename: input.file.name,
    });
    await putObject(key, input.file.bytes, input.file.mimeType);
    fileFields = {
      fileName: input.file.name.slice(0, 200),
      fileKey: key,
      fileSize: input.file.bytes.length,
      fileMime: input.file.mimeType.slice(0, 100),
    };
  }

  const update = await db.$raw.projectUpdate.create({
    data: {
      projectId,
      authorId,
      title: input.title.trim(),
      body: input.body.trim(),
      visibleToClient: input.visibleToClient ?? false,
      url: input.url?.trim() || null,
      ...fileFields,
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
  if (existing.fileKey) await deleteObject(existing.fileKey);
  await logActivity({
    userId: actorUserId,
    entityType: "Project",
    entityId: existing.project.id,
    action: "updated",
    metadata: { updateDeleted: existing.title },
  });
}

/**
 * Download an update's attached file. Team members get any update in their
 * tenant; a CLIENT caller only gets files on client-visible updates of
 * projects whose contact is linked to their user account.
 */
export async function getUpdateFileDownload(
  updateId: string,
  companyId: string,
  opts: { clientUserId?: string } = {},
) {
  const update = await db.$raw.projectUpdate.findFirst({
    where: {
      id: updateId,
      ...(opts.clientUserId
        ? {
            visibleToClient: true,
            project: { companyId, contact: { clientUserId: opts.clientUserId } },
          }
        : { project: { companyId } }),
    },
    select: { fileKey: true, fileName: true, fileMime: true },
  });
  if (!update?.fileKey) return null;
  const handle = await getObject(update.fileKey);
  if (!handle) return null;
  return {
    handle,
    name: update.fileName ?? "file",
    mimeType: update.fileMime ?? "application/octet-stream",
  };
}
