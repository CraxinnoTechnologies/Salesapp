"use server";

import { revalidatePath } from "next/cache";
import { TRPCError } from "@trpc/server";

import { auth } from "@/lib/auth";
import { runWithTenantContext } from "@/lib/db";
import { resolveTenantFromRequest } from "@/lib/tenant-resolve";
import { getServerCaller } from "@/lib/trpc-caller";
import {
  addDiscussionEntry,
  DiscussionServiceError,
} from "@/server/services/discussions";
import { Role } from "@prisma/client";

export type DiscussionActionState = { error?: string; ok?: true } | null;

// Entry creation is a server action because it can carry a file (same
// non-tRPC upload surface as attachments). Boundary checks mirror the
// discussions router's writer gate.
export async function addDiscussionEntryAction(
  projectId: string,
  _prev: DiscussionActionState,
  formData: FormData,
): Promise<DiscussionActionState> {
  const [session, tenant] = await Promise.all([auth(), resolveTenantFromRequest()]);
  if (!session?.user || !tenant) return { error: "Sign in required" };

  const roles = session.user.roles;
  const isSuper = roles.includes(Role.SUPER_ADMIN);
  if (!isSuper && session.user.companyId !== tenant.companyId) {
    return { error: "Not your workspace" };
  }
  const allowed: Role[] = [Role.COMPANY_ADMIN, Role.MANAGER, Role.TEAM_MEMBER];
  if (!isSuper && !roles.some((r) => allowed.includes(r))) {
    return { error: "Your role can't post here" };
  }

  const body = String(formData.get("body") ?? "");
  const url = String(formData.get("url") ?? "").trim();
  if (url && !/^https?:\/\//.test(url)) {
    return { error: "Links must start with http:// or https://" };
  }
  const file = formData.get("file");

  try {
    await runWithTenantContext({ kind: "tenant", companyId: tenant.companyId }, async () =>
      addDiscussionEntry(projectId, tenant.companyId, session.user.id, {
        body,
        url: url || null,
        file:
          file instanceof File && file.size > 0
            ? {
                name: file.name,
                mimeType: file.type || "application/octet-stream",
                bytes: Buffer.from(await file.arrayBuffer()),
              }
            : null,
      }),
    );
  } catch (err) {
    if (err instanceof DiscussionServiceError) return { error: err.message };
    throw err;
  }

  revalidatePath(`/projects/${projectId}/discussion`);
  return { ok: true };
}

export async function deleteDiscussionEntryAction(
  projectId: string,
  entryId: string,
): Promise<void> {
  const trpc = await getServerCaller();
  await trpc.discussions.delete({ id: entryId });
  revalidatePath(`/projects/${projectId}/discussion`);
}

export type AskClaudeState =
  | { answer: string; question: string }
  | { error: string }
  | null;

export async function askClaudeAction(
  projectId: string,
  _prev: AskClaudeState,
  formData: FormData,
): Promise<AskClaudeState> {
  const question = String(formData.get("question") ?? "").trim();
  if (!question) return { error: "Ask a question first" };
  try {
    const trpc = await getServerCaller();
    const result = await trpc.discussions.ask({ projectId, question });
    return { answer: result.answer, question };
  } catch (err) {
    if (err instanceof TRPCError) return { error: err.message };
    throw err;
  }
}
