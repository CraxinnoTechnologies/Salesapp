"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { redirect } from "next/navigation";
import { TRPCError } from "@trpc/server";

import { TENANT_CACHE_TAG } from "@/lib/tenant-resolve";
import { getServerCaller } from "@/lib/trpc-caller";

export async function selectPlanAction(planId: string): Promise<void> {
  try {
    const trpc = await getServerCaller();
    await trpc.billing.selectPlan({ planId });
  } catch (err) {
    if (err instanceof TRPCError) {
      redirect(`/settings/billing?error=${encodeURIComponent(err.message)}`);
    }
    throw err;
  }

  // The layout gates on the cached tenant lookup — invalidate it or the
  // workspace stays "locked" for up to 60s after upgrading. The path revalidate
  // uses the browser-visible root ("/" → rewritten to /app), matching the
  // convention used by every other action.
  revalidateTag(TENANT_CACHE_TAG);
  revalidatePath("/", "layout");
  redirect(`/?toast=${encodeURIComponent("Subscription activated — your workspace is unlocked")}`);
}
