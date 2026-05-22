"use server";

import { revalidatePath } from "next/cache";
import { TRPCError } from "@trpc/server";
import QRCode from "qrcode";

import { getServerCaller } from "@/lib/trpc-caller";

export type EnrollState =
  | { kind: "idle" }
  | { kind: "enrolling"; otpauthUrl: string; base32Secret: string; qrDataUrl: string }
  | { kind: "error"; message: string };

export async function beginEnrollAction(): Promise<EnrollState> {
  try {
    const trpc = await getServerCaller();
    const out = await trpc.twoFactor.begin();
    const qrDataUrl = await QRCode.toDataURL(out.otpauthUrl, { margin: 1, scale: 6 });
    return {
      kind: "enrolling",
      otpauthUrl: out.otpauthUrl,
      base32Secret: out.base32Secret,
      qrDataUrl,
    };
  } catch (err) {
    return {
      kind: "error",
      message: err instanceof TRPCError ? err.message : "Couldn't start enrollment",
    };
  }
}

export type ConfirmState = { error?: string } | null;

export async function confirmEnrollAction(
  _prev: ConfirmState,
  formData: FormData,
): Promise<ConfirmState> {
  const code = String(formData.get("code") ?? "");
  try {
    const trpc = await getServerCaller();
    await trpc.twoFactor.confirm({ code });
    revalidatePath("/settings/security");
    return null;
  } catch (err) {
    return { error: err instanceof TRPCError ? err.message : "Couldn't verify code" };
  }
}

export async function disable2FAAction(): Promise<void> {
  const trpc = await getServerCaller();
  await trpc.twoFactor.disable();
  revalidatePath("/settings/security");
}

export type GrantState = { error?: string; ok?: true } | null;

export async function grant2FAAction(
  _prev: GrantState,
  formData: FormData,
): Promise<GrantState> {
  const code = String(formData.get("code") ?? "");
  try {
    const trpc = await getServerCaller();
    await trpc.twoFactor.grant({ code });
    return { ok: true };
  } catch (err) {
    return { error: err instanceof TRPCError ? err.message : "Couldn't verify code" };
  }
}
