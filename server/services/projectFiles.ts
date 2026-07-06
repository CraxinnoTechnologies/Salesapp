// Project file metadata. The actual bytes live in R2; we only persist the
// object key + size + mimetype + audit fields.

import "server-only";

import { db } from "@/lib/db";
import { logActivity } from "@/server/services/activity";
import { buildObjectKey, getSignedDownloadUrl, getSignedUploadUrl, isR2Configured } from "@/lib/storage/r2";

async function assertProjectInTenant(
  projectId: string,
  companyId: string,
  clientUserId?: string,
) {
  const project = await db.$raw.project.findFirst({
    where: {
      id: projectId,
      companyId,
      // A CLIENT caller may only touch projects whose contact is linked to
      // their own account — not every project in the tenant.
      ...(clientUserId ? { contact: { clientUserId } } : {}),
    },
    select: { id: true },
  });
  if (!project) throw new Error("Project not found in tenant");
}

export async function listFiles(
  projectId: string,
  companyId: string,
  opts?: { clientUserId?: string },
) {
  await assertProjectInTenant(projectId, companyId, opts?.clientUserId);
  return db.$raw.projectFile.findMany({
    where: { projectId, visibleToClient: opts?.clientUserId ? true : undefined },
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
  opts?: { clientUserId?: string },
): Promise<string | null> {
  // A CLIENT caller only gets files that are (a) client-visible and (b) on a
  // project linked to their own account. Team callers get any file in-tenant.
  const file = await db.$raw.projectFile.findFirst({
    where: {
      id: fileId,
      project: {
        companyId,
        ...(opts?.clientUserId ? { contact: { clientUserId: opts.clientUserId } } : {}),
      },
      ...(opts?.clientUserId ? { visibleToClient: true } : {}),
    },
    select: { r2Key: true },
  });
  if (!file) return null;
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
