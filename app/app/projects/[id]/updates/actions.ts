"use server";

import { revalidatePath } from "next/cache";

import { auth } from "@/lib/auth";
import { runWithTenantContext } from "@/lib/db";
import { resolveTenantFromRequest } from "@/lib/tenant-resolve";
import { getServerCaller } from "@/lib/trpc-caller";
import { createUpdate } from "@/server/services/projectUpdates";
import { Role } from "@prisma/client";

export type UpdateState = { error?: string; ok?: true } | null;

// Direct-service server action (not tRPC) because updates can now carry a
// file — same non-tRPC upload surface as attachments/discussion. Boundary
// checks mirror the projectUpdates router's writer gate.
export async function createProjectUpdateAction(
  projectId: string,
  _prev: UpdateState,
  formData: FormData,
): Promise<UpdateState> {
  const [session, tenant] = await Promise.all([auth(), resolveTenantFromRequest()]);
  if (!session?.user || !tenant) return { error: "Sign in required" };

  const roles = session.user.roles;
  const isSuper = roles.includes(Role.SUPER_ADMIN);
  if (!isSuper && session.user.companyId !== tenant.companyId) {
    return { error: "Not your workspace" };
  }
  const allowed: Role[] = [Role.COMPANY_ADMIN, Role.MANAGER, Role.TEAM_MEMBER];
  if (!isSuper && !roles.some((r) => allowed.includes(r))) {
    return { error: "Your role can't post updates" };
  }

  const title = String(formData.get("title") ?? "").trim();
  const body = String(formData.get("body") ?? "").trim();
  const visibleToClient = formData.get("visibleToClient") === "on";
  const url = String(formData.get("url") ?? "").trim();
  if (!title || !body) return { error: "Title and body are required" };
  if (url && !/^https?:\/\//.test(url)) {
    return { error: "Links must start with http:// or https://" };
  }
  const file = formData.get("file");

  try {
    await runWithTenantContext({ kind: "tenant", companyId: tenant.companyId }, async () =>
      createUpdate(
        projectId,
        tenant.companyId,
        session.user.id,
        {
          title,
          body,
          visibleToClient,
          url: url || null,
          file:
            file instanceof File && file.size > 0
              ? {
                  name: file.name,
                  mimeType: file.type || "application/octet-stream",
                  bytes: Buffer.from(await file.arrayBuffer()),
                }
              : null,
        },
        session.user.id,
      ),
    );
  } catch (err) {
    if (err instanceof Error && /20 MB|not found/i.test(err.message)) {
      return { error: err.message };
    }
    throw err;
  }

  revalidatePath(`/projects/${projectId}/updates`);
  return { ok: true };
}

export async function deleteProjectUpdateAction(projectId: string, id: string): Promise<void> {
  const trpc = await getServerCaller();
  await trpc.projectUpdates.delete({ id });
  revalidatePath(`/projects/${projectId}/updates`);
}
