"use server";

import { TRPCError } from "@trpc/server";

import { getServerCaller } from "@/lib/trpc-caller";

export type IntakeSubmitResult =
  | { status: "ok"; complete: boolean; missing: number }
  | { status: "error"; message: string };

export async function submitIntakeAction(
  token: string,
  data: Record<string, string | string[]>,
): Promise<IntakeSubmitResult> {
  try {
    const trpc = await getServerCaller();
    const res = await trpc.projectApps.publicSubmit({ token, data });
    return { status: "ok", complete: res.complete, missing: res.missing };
  } catch (err) {
    if (err instanceof TRPCError) return { status: "error", message: err.message };
    throw err;
  }
}
