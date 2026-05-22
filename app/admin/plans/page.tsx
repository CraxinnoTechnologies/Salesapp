import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getServerCaller } from "@/lib/trpc-caller";
import { setPlanActiveAction } from "./actions";

export const dynamic = "force-dynamic";

export default async function PlansListPage(): Promise<React.ReactElement> {
  const trpc = await getServerCaller();
  const plans = await trpc.admin.plans.list();

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Plans</h1>
          <p className="text-sm text-muted-foreground">
            Pricing tiers available on signup. Inactive plans stay valid for
            existing subscriptions but won&rsquo;t accept new sign-ups.
          </p>
        </div>
        <Button asChild>
          <Link href="/admin/plans/new">New plan</Link>
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {plans.length === 0 ? (
          <Card className="col-span-full">
            <CardHeader>
              <CardTitle>No plans yet</CardTitle>
              <CardDescription>Create one before anyone can sign up.</CardDescription>
            </CardHeader>
          </Card>
        ) : null}

        {plans.map((p) => (
          <Card key={p.id}>
            <CardHeader>
              <div className="flex items-start justify-between">
                <div>
                  <CardTitle>{p.name}</CardTitle>
                  <CardDescription>
                    {p.currency} {String(p.basePrice)} · {p.includedSeats} seats included · +
                    {p.currency} {String(p.extraSeatPrice)}/seat
                  </CardDescription>
                </div>
                <span
                  className={
                    p.isActive
                      ? "rounded-full bg-secondary px-2 py-0.5 text-xs font-medium"
                      : "rounded-full border px-2 py-0.5 text-xs text-muted-foreground"
                  }
                >
                  {p.isActive ? "Active" : "Inactive"}
                </span>
              </div>
            </CardHeader>
            <CardContent className="flex items-center justify-between text-xs text-muted-foreground">
              <div>
                {p.billingPeriod === "YEARLY" ? "Billed yearly" : "Billed monthly"} ·{" "}
                {p.trialDays}-day trial
              </div>
              <div className="flex items-center gap-2">
                <Button asChild variant="outline" size="sm">
                  <Link href={`/admin/plans/${p.id}`}>Edit</Link>
                </Button>
                <form
                  action={async () => {
                    "use server";
                    await setPlanActiveAction(p.id, !p.isActive);
                  }}
                >
                  <Button variant="ghost" size="sm" type="submit">
                    {p.isActive ? "Deactivate" : "Activate"}
                  </Button>
                </form>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
