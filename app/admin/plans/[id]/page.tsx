import { notFound } from "next/navigation";

import { getServerCaller } from "@/lib/trpc-caller";
import { PlanForm } from "../plan-form";

export const dynamic = "force-dynamic";

export default async function EditPlanPage({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<React.ReactElement> {
  const { id } = await params;
  const trpc = await getServerCaller();
  const plans = await trpc.admin.plans.list();
  const plan = plans.find((p) => p.id === id);
  if (!plan) notFound();

  const features = (plan.features as Record<string, boolean>) ?? {};

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold tracking-tight">Edit plan</h1>
      <PlanForm
        initial={{
          id: plan.id,
          name: plan.name,
          basePrice: String(plan.basePrice),
          includedSeats: plan.includedSeats,
          extraSeatPrice: String(plan.extraSeatPrice),
          currency: plan.currency,
          billingPeriod: plan.billingPeriod,
          trialDays: plan.trialDays,
          features,
        }}
      />
    </div>
  );
}
