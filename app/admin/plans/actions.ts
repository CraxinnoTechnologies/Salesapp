"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { TRPCError } from "@trpc/server";

import { getServerCaller } from "@/lib/trpc-caller";
import { BillingPeriod } from "@prisma/client";

const FEATURE_KEYS = ["leads", "quotes", "invoices", "projects", "clientPortal"] as const;

export type PlanFormState = {
  error?: string;
  fieldErrors?: Record<string, string>;
} | null;

function parsePlanForm(formData: FormData) {
  const features: Record<string, boolean> = {};
  for (const key of FEATURE_KEYS) {
    features[key] = formData.get(`feature_${key}`) === "on";
  }
  return {
    name: String(formData.get("name") ?? "").trim(),
    basePrice: String(formData.get("basePrice") ?? ""),
    includedSeats: Number(formData.get("includedSeats") ?? 0),
    extraSeatPrice: String(formData.get("extraSeatPrice") ?? ""),
    currency: String(formData.get("currency") ?? "USD"),
    billingPeriod:
      formData.get("billingPeriod") === "YEARLY" ? BillingPeriod.YEARLY : BillingPeriod.MONTHLY,
    trialDays: Number(formData.get("trialDays") ?? 14),
    features,
  };
}

export async function createPlanAction(_prev: PlanFormState, formData: FormData): Promise<PlanFormState> {
  const input = parsePlanForm(formData);
  try {
    const trpc = await getServerCaller();
    await trpc.admin.plans.create(input);
  } catch (err) {
    if (err instanceof TRPCError) return { error: err.message };
    throw err;
  }
  revalidatePath("/admin/plans");
  // Browser-facing path: the admin host's middleware rewrite adds the /admin
  // prefix, so redirects (unlike revalidatePath) must stay host-relative.
  redirect("/plans");
}

export async function updatePlanAction(
  id: string,
  _prev: PlanFormState,
  formData: FormData,
): Promise<PlanFormState> {
  const patch = parsePlanForm(formData);
  try {
    const trpc = await getServerCaller();
    await trpc.admin.plans.update({ id, patch });
  } catch (err) {
    if (err instanceof TRPCError) return { error: err.message };
    throw err;
  }
  revalidatePath("/admin/plans");
  revalidatePath(`/admin/plans/${id}`);
  redirect("/plans");
}

export async function setPlanActiveAction(id: string, isActive: boolean): Promise<void> {
  const trpc = await getServerCaller();
  await trpc.admin.plans.setActive({ id, isActive });
  revalidatePath("/admin/plans");
}
