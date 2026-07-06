import { Check } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { auth } from "@/lib/auth";
import { getServerCaller } from "@/lib/trpc-caller";
import { computeAccessState, type AccessState } from "@/server/services/billing";
import { Role } from "@prisma/client";

import { selectPlanAction } from "./actions";

export const dynamic = "force-dynamic";

const FEATURE_LABELS: Record<string, string> = {
  leads: "Leads pipeline",
  quotes: "Quotes",
  invoices: "Invoices",
  projects: "Projects",
  clientPortal: "Client portal",
};

function statusLine(state: AccessState): string {
  switch (state.kind) {
    case "active":
      return "Your subscription is active.";
    case "trial":
    case "trial_ending_soon":
      return `Free trial — ${state.daysLeft} day${state.daysLeft === 1 ? "" : "s"} left. Pick a plan below to keep access after it ends.`;
    case "trial_expired":
      return "Your free trial has ended. Pick a plan below to unlock the workspace.";
    case "past_due":
      return `Payment failed — ${state.daysLeft} day${state.daysLeft === 1 ? "" : "s"} of grace left.`;
    case "blocked":
      return `Subscription ${state.reason}. Pick a plan below to restore access.`;
  }
}

export default async function BillingSettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}): Promise<React.ReactElement> {
  const [session, params] = await Promise.all([auth(), searchParams]);
  const isAdmin =
    session?.user.roles.includes(Role.COMPANY_ADMIN) ||
    session?.user.roles.includes(Role.SUPER_ADMIN);

  if (!isAdmin) {
    return (
      <div className="flex flex-col gap-2 py-12 text-center">
        <h1 className="text-xl font-semibold tracking-tight">Billing</h1>
        <p className="text-sm text-muted-foreground">
          Only your CompanyAdmin can manage the subscription.
        </p>
      </div>
    );
  }

  const trpc = await getServerCaller();
  const { subscription, plans } = await trpc.billing.overview();

  const access = computeAccessState({
    status: subscription?.status ?? null,
    trialEndsAt: subscription?.trialEndsAt ?? null,
    currentPeriodEnd: subscription?.currentPeriodEnd ?? null,
  });

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Billing</h1>
        <p className="text-sm text-muted-foreground">{statusLine(access)}</p>
      </div>

      {params.error ? (
        <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {params.error}
        </p>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Current subscription</CardTitle>
          <CardDescription>
            {subscription
              ? `${subscription.plan.name} · ${subscription.status}`
              : "No subscription on record"}
          </CardDescription>
        </CardHeader>
        {subscription ? (
          <CardContent className="space-y-1 text-sm text-muted-foreground">
            <p>
              Seats: <span className="text-foreground">{subscription.seatCount}</span> (
              {subscription.plan.includedSeats} included, extra at {subscription.plan.currency}{" "}
              {subscription.plan.extraSeatPrice.toString()}/seat)
            </p>
            {subscription.trialEndsAt ? (
              <p>
                Trial ends:{" "}
                <span className="text-foreground">
                  {subscription.trialEndsAt.toLocaleDateString()}
                </span>
              </p>
            ) : null}
            <p>
              Current period:{" "}
              <span className="text-foreground">
                {subscription.currentPeriodStart.toLocaleDateString()} →{" "}
                {subscription.currentPeriodEnd.toLocaleDateString()}
              </span>
            </p>
          </CardContent>
        ) : null}
      </Card>

      <div>
        <h2 className="text-lg font-semibold tracking-tight">Plans</h2>
        <p className="text-sm text-muted-foreground">
          Switching starts a fresh billing period on the new plan immediately.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {plans.length === 0 ? (
          <Card className="col-span-full">
            <CardHeader>
              <CardTitle>No plans available</CardTitle>
              <CardDescription>
                The platform hasn&rsquo;t published any plans yet — contact support.
              </CardDescription>
            </CardHeader>
          </Card>
        ) : null}

        {plans.map((plan) => {
          const isCurrent =
            subscription?.plan.id === plan.id && subscription?.status === "ACTIVE";
          const features = Object.entries(
            (plan.features ?? {}) as Record<string, boolean>,
          ).filter(([, enabled]) => enabled);

          return (
            <Card key={plan.id} className="flex flex-col">
              <CardHeader>
                <CardTitle>{plan.name}</CardTitle>
                <CardDescription>
                  <span className="text-2xl font-semibold text-foreground">
                    {plan.currency} {plan.basePrice.toString()}
                  </span>{" "}
                  / {plan.billingPeriod === "YEARLY" ? "year" : "month"}
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-1 flex-col gap-4">
                <ul className="flex-1 space-y-2 text-sm text-muted-foreground">
                  <li className="flex items-center gap-2">
                    <Check className="size-4 shrink-0" aria-hidden />
                    {plan.includedSeats} seats included, then {plan.currency}{" "}
                    {plan.extraSeatPrice.toString()}/seat
                  </li>
                  {features.map(([key]) => (
                    <li key={key} className="flex items-center gap-2">
                      <Check className="size-4 shrink-0" aria-hidden />
                      {FEATURE_LABELS[key] ?? key}
                    </li>
                  ))}
                </ul>
                <form
                  action={async () => {
                    "use server";
                    await selectPlanAction(plan.id);
                  }}
                >
                  <Button type="submit" disabled={isCurrent} className="w-full">
                    {isCurrent ? "Current plan" : `Switch to ${plan.name}`}
                  </Button>
                </form>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Payment method</CardTitle>
          <CardDescription>
            Card collection via Stripe goes live once payment keys are configured. Until then,
            plan changes here activate the subscription directly.
          </CardDescription>
        </CardHeader>
      </Card>
    </div>
  );
}
