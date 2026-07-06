"use server";

import { revalidatePath } from "next/cache";
import { TRPCError } from "@trpc/server";

import { getServerCaller } from "@/lib/trpc-caller";
import { AppPlatform, ProjectAppStatus } from "@prisma/client";

export type AppActionState = { error?: string; ok?: true } | null;

function revalidate(projectId: string): void {
  // Browser-visible paths (no /app prefix) — the middleware rewrite is
  // transparent to revalidatePath, matching every other action in the app.
  revalidatePath(`/projects/${projectId}/apps`);
  revalidatePath(`/projects/${projectId}`, "layout"); // tab count
}

export async function createAppAction(
  projectId: string,
  _prev: AppActionState,
  formData: FormData,
): Promise<AppActionState> {
  const name = String(formData.get("name") ?? "").trim();
  const platform = formData.get("platform") === "ANDROID" ? AppPlatform.ANDROID : AppPlatform.IOS;
  if (!name) return { error: "Give the app a name" };

  try {
    const trpc = await getServerCaller();
    await trpc.projectApps.create({ projectId, name, platform });
  } catch (err) {
    if (err instanceof TRPCError) return { error: err.message };
    throw err;
  }
  revalidate(projectId);
  return { ok: true };
}

export async function setAppStatusAction(
  projectId: string,
  appId: string,
  status: ProjectAppStatus,
): Promise<void> {
  const trpc = await getServerCaller();
  await trpc.projectApps.setStatus({ id: appId, status });
  revalidate(projectId);
}

export async function setStoreUrlAction(
  projectId: string,
  appId: string,
  _prev: AppActionState,
  formData: FormData,
): Promise<AppActionState> {
  const raw = String(formData.get("storeUrl") ?? "").trim();
  try {
    const trpc = await getServerCaller();
    await trpc.projectApps.setStoreUrl({ id: appId, storeUrl: raw === "" ? null : raw });
  } catch (err) {
    if (err instanceof TRPCError) {
      return { error: err.message.includes("https") || err.message.toLowerCase().includes("url")
        ? "Enter a full https:// store link"
        : err.message };
    }
    throw err;
  }
  revalidate(projectId);
  return { ok: true };
}

export async function regenerateAppLinkAction(projectId: string, appId: string): Promise<void> {
  const trpc = await getServerCaller();
  await trpc.projectApps.regenerateToken({ id: appId });
  revalidate(projectId);
}

export async function deleteAppAction(projectId: string, appId: string): Promise<void> {
  const trpc = await getServerCaller();
  await trpc.projectApps.delete({ id: appId });
  revalidate(projectId);
}
