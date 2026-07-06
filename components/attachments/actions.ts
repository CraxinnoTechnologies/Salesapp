"use server";

import { revalidatePath } from "next/cache";

import { auth } from "@/lib/auth";
import { resolveTenantFromRequest } from "@/lib/tenant-resolve";
import { runWithTenantContext } from "@/lib/db";
import {
  addAttachment,
  AttachmentServiceError,
  type AttachmentParent,
} from "@/server/services/attachments";
import { Role } from "@prisma/client";

export type UploadAttachmentState = { error?: string; ok?: true } | null;

// File bytes can't ride tRPC/superjson, so this is the one non-tRPC mutation
// surface for attachments (mirrors the spec's REST exception for uploads).
// It re-implements the boundary checks a roleProcedure would do: session,
// tenant membership, and per-entity roles — quotes allow SALES_REP (their
// domain), invoices are COMPANY_ADMIN/MANAGER like the invoices writer gate.
export async function uploadAttachmentAction(
  parent: AttachmentParent,
  revalidate: string,
  _prev: UploadAttachmentState,
  formData: FormData,
): Promise<UploadAttachmentState> {
  const [session, tenant] = await Promise.all([auth(), resolveTenantFromRequest()]);
  if (!session?.user || !tenant) return { error: "Sign in required" };

  const roles = session.user.roles;
  const isSuper = roles.includes(Role.SUPER_ADMIN);
  if (!isSuper && session.user.companyId !== tenant.companyId) {
    return { error: "Not your workspace" };
  }
  const allowed: Role[] =
    "quoteId" in parent
      ? [Role.COMPANY_ADMIN, Role.MANAGER, Role.SALES_REP]
      : [Role.COMPANY_ADMIN, Role.MANAGER];
  if (!isSuper && !roles.some((r) => allowed.includes(r))) {
    return { error: "Your role can't upload files here" };
  }

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { error: "Choose a file first" };
  }

  try {
    const bytes = Buffer.from(await file.arrayBuffer());
    await runWithTenantContext({ kind: "tenant", companyId: tenant.companyId }, () =>
      addAttachment(parent, tenant.companyId, session.user.id, {
        name: file.name,
        mimeType: file.type || "application/octet-stream",
        bytes,
      }),
    );
  } catch (err) {
    if (err instanceof AttachmentServiceError) return { error: err.message };
    throw err;
  }

  revalidatePath(revalidate);
  return { ok: true };
}

export async function deleteAttachmentAction(id: string, revalidate: string): Promise<void> {
  const { getServerCaller } = await import("@/lib/trpc-caller");
  const trpc = await getServerCaller();
  await trpc.attachments.delete({ id });
  revalidatePath(revalidate);
}
