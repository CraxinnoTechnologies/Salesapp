"use server";

import { revalidatePath } from "next/cache";
import { TRPCError } from "@trpc/server";

import { getServerCaller } from "@/lib/trpc-caller";

export type TeamActionState = { error?: string; ok?: true } | null;

export async function addMemberAction(
  projectId: string,
  _prev: TeamActionState,
  formData: FormData,
): Promise<TeamActionState> {
  const userId = String(formData.get("userId") ?? "").trim();
  const role = String(formData.get("role") ?? "").trim() || undefined;
  if (!userId) return { error: "Pick a member" };
  try {
    const trpc = await getServerCaller();
    await trpc.projects.addMember({ projectId, userId, role });
    revalidatePath(`/projects/${projectId}/team`);
    return { ok: true };
  } catch (err) {
    if (err instanceof TRPCError) return { error: err.message };
    throw err;
  }
}

export async function removeMemberAction(projectId: string, userId: string): Promise<void> {
  const trpc = await getServerCaller();
  await trpc.projects.removeMember({ projectId, userId });
  revalidatePath(`/projects/${projectId}/team`);
}
