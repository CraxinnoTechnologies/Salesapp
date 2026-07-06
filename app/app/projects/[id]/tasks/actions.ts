"use server";

import { revalidatePath } from "next/cache";
import { TRPCError } from "@trpc/server";

import { getServerCaller } from "@/lib/trpc-caller";
import { TaskStatus } from "@prisma/client";

export type TaskActionState = { error?: string; ok?: true } | null;

export async function createTaskAction(
  projectId: string,
  _prev: TaskActionState,
  formData: FormData,
): Promise<TaskActionState> {
  const title = String(formData.get("title") ?? "").trim();
  const assigneeId = (String(formData.get("assigneeId") ?? "").trim() || null) as string | null;
  const milestoneId = (String(formData.get("milestoneId") ?? "").trim() || null) as string | null;
  const dueDateStr = String(formData.get("dueDate") ?? "").trim();
  if (!title) return { error: "Title required" };

  try {
    const trpc = await getServerCaller();
    await trpc.tasks.create({
      projectId,
      data: {
        title,
        assigneeId,
        milestoneId,
        dueDate: dueDateStr ? new Date(dueDateStr) : null,
      },
    });
    revalidatePath(`/projects/${projectId}/tasks`);
    return { ok: true };
  } catch (err) {
    if (err instanceof TRPCError) return { error: err.message };
    throw err;
  }
}

export async function setTaskStatusAction(
  projectId: string,
  taskId: string,
  status: TaskStatus,
): Promise<void> {
  const trpc = await getServerCaller();
  await trpc.tasks.update({ id: taskId, patch: { status } });
  revalidatePath(`/projects/${projectId}/tasks`);
}

export async function deleteTaskAction(projectId: string, taskId: string): Promise<void> {
  const trpc = await getServerCaller();
  await trpc.tasks.delete({ id: taskId });
  revalidatePath(`/projects/${projectId}/tasks`);
}
