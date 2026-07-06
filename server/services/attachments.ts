// Reference-file attachments on quotes and invoices. Metadata lives in the
// Attachment row (companyId scoped directly); bytes go through the storage
// seam in lib/storage/files.ts (R2 or local-disk dev fallback).

import "server-only";

import { db } from "@/lib/db";
import { buildStorageKey, deleteObject, getObject, putObject, type DownloadHandle } from "@/lib/storage/files";
import { logActivity } from "@/server/services/activity";

export class AttachmentServiceError extends Error {
  constructor(
    public code: "NOT_FOUND" | "TOO_LARGE" | "EMPTY",
    message: string,
  ) {
    super(message);
    this.name = "AttachmentServiceError";
  }
}

export const MAX_ATTACHMENT_BYTES = 20 * 1024 * 1024; // 20 MB

export type AttachmentParent = { quoteId: string } | { invoiceId: string };

// Verify the parent quote/invoice belongs to this tenant before any write.
async function assertParentInTenant(parent: AttachmentParent, companyId: string): Promise<void> {
  const found =
    "quoteId" in parent
      ? await db.$raw.quote.findFirst({ where: { id: parent.quoteId, companyId }, select: { id: true } })
      : await db.$raw.invoice.findFirst({ where: { id: parent.invoiceId, companyId }, select: { id: true } });
  if (!found) {
    throw new AttachmentServiceError("NOT_FOUND", "Record not found in this workspace");
  }
}

const attachmentSelect = {
  id: true,
  name: true,
  size: true,
  mimeType: true,
  uploadedAt: true,
  uploadedBy: { select: { id: true, name: true } },
} as const;

export async function listAttachments(parent: AttachmentParent, companyId: string) {
  await assertParentInTenant(parent, companyId);
  return db.$raw.attachment.findMany({
    where: { companyId, ...parent },
    orderBy: { uploadedAt: "desc" },
    select: attachmentSelect,
  });
}

export async function addAttachment(
  parent: AttachmentParent,
  companyId: string,
  actorUserId: string,
  file: { name: string; mimeType: string; bytes: Buffer },
) {
  if (file.bytes.length === 0) {
    throw new AttachmentServiceError("EMPTY", "That file is empty");
  }
  if (file.bytes.length > MAX_ATTACHMENT_BYTES) {
    throw new AttachmentServiceError("TOO_LARGE", "Files can be at most 20 MB");
  }
  await assertParentInTenant(parent, companyId);

  const scope = "quoteId" in parent ? `quotes/${parent.quoteId}` : `invoices/${parent.invoiceId}`;
  const storageKey = buildStorageKey({ companyId, scope, filename: file.name });
  await putObject(storageKey, file.bytes, file.mimeType);

  const attachment = await db.$raw.attachment.create({
    data: {
      companyId,
      ...parent,
      uploadedById: actorUserId,
      name: file.name.slice(0, 200),
      storageKey,
      size: file.bytes.length,
      mimeType: file.mimeType.slice(0, 100),
    },
    select: attachmentSelect,
  });

  await logActivity({
    userId: actorUserId,
    entityType: "quoteId" in parent ? "Quote" : "Invoice",
    entityId: "quoteId" in parent ? parent.quoteId : parent.invoiceId,
    action: "updated",
    metadata: { fileAttached: attachment.name, size: attachment.size },
  });

  return attachment;
}

export async function deleteAttachment(
  id: string,
  companyId: string,
  actorUserId: string,
): Promise<void> {
  const attachment = await db.$raw.attachment.findFirst({
    where: { id, companyId },
    select: { id: true, name: true, storageKey: true, quoteId: true, invoiceId: true },
  });
  if (!attachment) throw new AttachmentServiceError("NOT_FOUND", "Attachment not found");

  await db.$raw.attachment.delete({ where: { id: attachment.id } });
  await deleteObject(attachment.storageKey);

  await logActivity({
    userId: actorUserId,
    entityType: attachment.quoteId ? "Quote" : "Invoice",
    entityId: attachment.quoteId ?? attachment.invoiceId!,
    action: "updated",
    metadata: { fileDeleted: attachment.name },
  });
}

export async function getAttachmentDownload(
  id: string,
  companyId: string,
): Promise<{ handle: DownloadHandle; name: string; mimeType: string } | null> {
  const attachment = await db.$raw.attachment.findFirst({
    where: { id, companyId },
    select: { storageKey: true, name: true, mimeType: true },
  });
  if (!attachment) return null;
  const handle = await getObject(attachment.storageKey);
  if (!handle) return null;
  return { handle, name: attachment.name, mimeType: attachment.mimeType };
}
