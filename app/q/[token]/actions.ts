"use server";

import { revalidatePath } from "next/cache";
import { TRPCError } from "@trpc/server";

import { getServerCaller } from "@/lib/trpc-caller";

export type QuoteActionResult =
  | { status: "ok"; invoiceId: string | null }
  | { status: "error"; message: string };

export async function acceptQuoteAction(token: string): Promise<QuoteActionResult> {
  try {
    const trpc = await getServerCaller();
    const res = await trpc.quotes.publicAccept({ token });
    revalidatePath(`/q/${token}`);
    return { status: "ok", invoiceId: res.invoiceId };
  } catch (err) {
    if (err instanceof TRPCError) return { status: "error", message: err.message };
    throw err;
  }
}

export async function rejectQuoteAction(token: string): Promise<QuoteActionResult> {
  try {
    const trpc = await getServerCaller();
    await trpc.quotes.publicReject({ token });
    revalidatePath(`/q/${token}`);
    return { status: "ok", invoiceId: null };
  } catch (err) {
    if (err instanceof TRPCError) return { status: "error", message: err.message };
    throw err;
  }
}
