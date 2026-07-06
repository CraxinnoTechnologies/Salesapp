"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { TRPCError } from "@trpc/server";

import { getServerCaller } from "@/lib/trpc-caller";
import { ProjectStatus } from "@prisma/client";

export type ProjectState = { error?: string } | null;

function readProject(formData: FormData) {
  return {
    name: String(formData.get("name") ?? "").trim(),
    contactId: String(formData.get("contactId") ?? "").trim(),
    description: String(formData.get("description") ?? "").trim() || undefined,
    status: (String(formData.get("status") ?? "ACTIVE") as ProjectStatus) ?? ProjectStatus.ACTIVE,
    startDate: (formData.get("startDate") ? new Date(String(formData.get("startDate"))) : null) as Date | null,
    deliveryDate: (formData.get("deliveryDate") ? new Date(String(formData.get("deliveryDate"))) : null) as Date | null,
    quoteId: (String(formData.get("quoteId") ?? "").trim() || null) as string | null,
  };
}

export async function createProjectAction(
  _prev: ProjectState,
  formData: FormData,
): Promise<ProjectState> {
  const input = readProject(formData);
  if (!input.name) return { error: "Name is required" };
  if (!input.contactId) return { error: "Pick a contact" };
  try {
    const trpc = await getServerCaller();
    const p = await trpc.projects.create(input);
    revalidatePath("/projects");
    redirect(`/projects/${p.id}?toast=${encodeURIComponent("Project created")}`);
  } catch (err) {
    if (err instanceof TRPCError) return { error: err.message };
    throw err;
  }
}

export async function updateProjectAction(
  id: string,
  _prev: ProjectState,
  formData: FormData,
): Promise<ProjectState> {
  const patch = readProject(formData);
  try {
    const trpc = await getServerCaller();
    await trpc.projects.update({ id, patch });
    revalidatePath("/projects");
    revalidatePath(`/projects/${id}`);
    return null;
  } catch (err) {
    if (err instanceof TRPCError) return { error: err.message };
    throw err;
  }
}
