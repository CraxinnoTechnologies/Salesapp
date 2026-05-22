// Project file metadata. The actual bytes live in R2; we only persist the
// object key + size + mimetype + audit fields.

import "server-only";

import { db } from "@/lib/db";
import { logActivity } from "@/server/services/activity";
import { buildObjectKey, getSignedDownloadUrl, getSignedUploadUrl, isR2Configured } from "@/lib/storage/r2";

async function assertProjectInTenant(projectId: string, companyId: string) {
  const project = await db.$raw.project.findFirst({
    where: { id: projectId, companyId },
    select: { id: true },
  });
  if (!project) throw new Error("Project not found in tenant");
}

export async function listFiles(
  projectId: string,
  companyId: string,
  opts?: { clientOnly?: boolean },
) {
  await assertProjectInTenant(projectId, companyId);
  return db.$raw.projectFile.findMany({
    where: { projectId, visibleToClient: opts?.clientOnly ? true : undefined },
    orderBy: { uploadedAt: "desc" },
    include: { uploadedBy: { select: { id: true, name: true } } },
  });
}

export type PrepareUploadInput = {
  projectId: string;
  companyId: string;
  filename: string;
  mimeType: string;
};

export async function prepareUpload(input: PrepareUploadInput): Promise<{
  uploadUrl: string;
  key: string;
} | null> {
  if (!isR2Configured()) return null;
  await assertProjectInTenant(input.projectId, input.companyId);
  const key = buildObjectKey({
    companyId: input.companyId,
    projectId: input.projectId,
    filename: input.filename,
  });
  const uploadUrl = await getSignedUploadUrl({ key, contentType: input.mimeType });
  if (!uploadUrl) return null;
  return { uploadUrl, key };
}

export type RecordUploadInput = {
  projectId: string;
  companyId: string;
  uploadedById: string;
  name: string;
  r2Key: string;
  size: number;
  mimeType: string;
  visibleToClient?: boolean;
};

export async function recordUpload(input: RecordUploadInput, actorUserId: string) {
  await assertProjectInTenant(input.projectId, input.companyId);
  const file = await db.$raw.projectFile.create({
    data: {
      projectId: input.projectId,
      uploadedById: input.uploadedById,
      name: input.name,
      r2Key: input.r2Key,
      size: input.size,
      mimeType: input.mimeType,
      visibleToClient: input.visibleToClient ?? false,
    },
  });
  await logActivity({
    userId: actorUserId,
    entityType: "Project",
    entityId: input.projectId,
    action: "updated",
    metadata: { fileUploaded: file.name, size: file.size },
  });
  return file;
}

export async function getFileDownloadUrl(
  fileId: string,
  companyId: string,
): Promise<string | null> {
  const file = await db.$raw.projectFile.findUnique({
    where: { id: fileId },
    include: { project: { select: { companyId: true } } },
  });
  if (!file || file.project.companyId !== companyId) return null;
  return getSignedDownloadUrl(file.r2Key);
}

export async function deleteFile(fileId: string, companyId: string, actorUserId: string) {
  const file = await db.$raw.projectFile.findUnique({
    where: { id: fileId },
    include: { project: { select: { companyId: true, id: true } } },
  });
  if (!file || file.project.companyId !== companyId) throw new Error("File not found");
  await db.$raw.projectFile.delete({ where: { id: fileId } });
  await logActivity({
    userId: actorUserId,
    entityType: "Project",
    entityId: file.project.id,
    action: "updated",
    metadata: { fileDeleted: file.name },
  });
  // Note: the R2 object is left behind for now — async cleanup belongs in
  // a background job (Phase 6).
}
