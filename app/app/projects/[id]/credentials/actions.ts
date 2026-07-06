"use server";

import { revalidatePath } from "next/cache";
import { TRPCError } from "@trpc/server";

import { getServerCaller } from "@/lib/trpc-caller";

export type CredentialState = { error?: string; ok?: true } | null;

export async function addCredentialAction(
  projectId: string,
  _prev: CredentialState,
  formData: FormData,
): Promise<CredentialState> {
  const label = String(formData.get("label") ?? "").trim();
  const type = String(formData.get("type") ?? "").trim();
  const value = String(formData.get("value") ?? "");
  const notes = String(formData.get("notes") ?? "").trim() || undefined;

  if (!label || !type || !value) return { error: "Label, type and value are required" };

  try {
    const trpc = await getServerCaller();
    await trpc.credentials.add({ projectId, label, type, value, notes });
    revalidatePath(`/projects/${projectId}/credentials`);
    return { ok: true };
  } catch (err) {
    if (err instanceof TRPCError) return { error: err.message };
    throw err;
  }
}

export async function deleteCredentialAction(projectId: string, id: string): Promise<void> {
  const trpc = await getServerCaller();
  await trpc.credentials.delete({ id });
  revalidatePath(`/projects/${projectId}/credentials`);
}

export type RevealResult =
  | { kind: "ok"; value: string }
  | { kind: "needs_2fa" }
  | { kind: "needs_enroll" }
  | { kind: "error"; message: string };

export async function revealCredentialAction(id: string): Promise<RevealResult> {
  try {
    const trpc = await getServerCaller();
    const result = await trpc.credentials.reveal({ id });
    return { kind: "ok", value: result.value };
  } catch (err) {
    if (err instanceof TRPCError) {
      if (err.message.toLowerCase().includes("enroll")) return { kind: "needs_enroll" };
      if (err.message.toLowerCase().includes("6-digit") || err.message.toLowerCase().includes("step-up")) {
        return { kind: "needs_2fa" };
      }
      return { kind: "error", message: err.message };
    }
    throw err;
  }
}

export async function grantTwoFactorAction(code: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const trpc = await getServerCaller();
    await trpc.twoFactor.grant({ code });
    return { ok: true };
  } catch (err) {
    if (err instanceof TRPCError) return { ok: false, error: err.message };
    throw err;
  }
}
