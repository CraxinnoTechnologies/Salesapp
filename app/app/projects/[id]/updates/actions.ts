"use server";

import { revalidatePath } from "next/cache";
import { TRPCError } from "@trpc/server";

import { getServerCaller } from "@/lib/trpc-caller";

export type UpdateState = { error?: string } | null;

export async function createProjectUpdateAction(
  projectId: string,
  _prev: UpdateState,
  formData: FormData,
): Promise<UpdateState> {
  const title = String(formData.get("title") ?? "").trim();
  const body = String(formData.get("body") ?? "").trim();
  const visibleToClient = formData.get("visibleToClient") === "on";
  if (!title || !body) return { error: "Title and body are required" };

  try {
    const trpc = await getServerCaller();
    await trpc.projectUpdates.create({ projectId, title, body, visibleToClient });
    revalidatePath(`/projects/${projectId}/updates`);
    return null;
  } catch (err) {
    if (err instanceof TRPCError) return { error: err.message };
    throw err;
  }
}

export async function deleteProjectUpdateAction(projectId: string, id: string): Promise<void> {
  const trpc = await getServerCaller();
  await trpc.projectUpdates.delete({ id });
  revalidatePath(`/projects/${projectId}/updates`);
}
