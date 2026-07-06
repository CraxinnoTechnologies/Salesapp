"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { TRPCError } from "@trpc/server";

import { getServerCaller } from "@/lib/trpc-caller";

export type ProfileState = { error?: string } | null;

export async function updateProfileAction(
  _prev: ProfileState,
  formData: FormData,
): Promise<ProfileState> {
  const name = String(formData.get("name") ?? "").trim();
  if (!name) return { error: "Name is required" };

  try {
    const trpc = await getServerCaller();
    await trpc.profile.updateName({ name });
  } catch (err) {
    if (err instanceof TRPCError) return { error: err.message };
    throw err;
  }
  revalidatePath("/settings/profile");
  redirect(`/settings/profile?toast=${encodeURIComponent("Profile updated")}`);
}
