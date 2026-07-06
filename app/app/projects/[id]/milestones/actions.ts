"use server";

import { revalidatePath } from "next/cache";
import { TRPCError } from "@trpc/server";

import { getServerCaller } from "@/lib/trpc-caller";
import { MilestoneStatus } from "@prisma/client";

export type MilestoneState = { error?: string; ok?: true } | null;

export async function createMilestoneAction(
  projectId: string,
  _prev: MilestoneState,
  formData: FormData,
): Promise<MilestoneState> {
  const title = String(formData.get("title") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim() || undefined;
  const dueDateStr = String(formData.get("dueDate") ?? "").trim();
  if (!title) return { error: "Title required" };

  try {
    const trpc = await getServerCaller();
    await trpc.milestones.create({
      projectId,
      data: {
        title,
        description,
        dueDate: dueDateStr ? new Date(dueDateStr) : null,
      },
    });
    revalidatePath(`/projects/${projectId}/milestones`);
    return { ok: true };
  } catch (err) {
    if (err instanceof TRPCError) return { error: err.message };
    throw err;
  }
}

export async function setMilestoneStatusAction(
  projectId: string,
  milestoneId: string,
  status: MilestoneStatus,
): Promise<void> {
  const trpc = await getServerCaller();
  await trpc.milestones.update({ id: milestoneId, patch: { status } });
  revalidatePath(`/projects/${projectId}/milestones`);
}

export async function deleteMilestoneAction(
  projectId: string,
  milestoneId: string,
): Promise<void> {
  const trpc = await getServerCaller();
  await trpc.milestones.delete({ id: milestoneId });
  revalidatePath(`/projects/${projectId}/milestones`);
}
