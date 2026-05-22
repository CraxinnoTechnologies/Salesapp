import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { db } from "@/lib/db";

export const revalidate = 60; // cache 1m — pricing changes are infrequent

export default async function PricingPage(): Promise<React.ReactElement> {
  const plans = await db.$raw.plan.findMany({
    where: { isActive: true },
    orderBy: { basePrice: "asc" },
  });

  return (
    <section className="mx-auto flex w-full max-w-6xl flex-col gap-10 px-6 py-16">
      <header className="flex flex-col items-center gap-3 text-center">
        <h1 className="text-4xl font-semibold tracking-tight">Pricing</h1>
        <p className="max-w-2xl text-muted-foreground">
          One transparent plan to start. Add seats as you grow — no surprises.
          {plans.length > 0
            ? ` All plans include a ${plans[0]!.trialDays}-day free trial. No card required.`
            : null}
        </p>
      </header>

      {plans.length === 0 ? (
        <p className="text-center text-muted-foreground">
          Pricing details are being updated. Check back shortly.
        </p>
      ) : (
        <div className="mx-auto grid w-full max-w-4xl grid-cols-1 gap-6 md:grid-cols-3">
          {plans.map((plan) => (
            <Card key={plan.id}>
              <CardHeader>
                <CardTitle className="text-xl">{plan.name}</CardTitle>
                <CardDescription>
                  Billed {plan.billingPeriod.toLowerCase()} · {plan.trialDays}-day free trial
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-4 pb-8">
                <div className="flex items-baseline gap-1">
                  <span className="text-4xl font-semibold">
                    {plan.currency} {Number(plan.basePrice).toFixed(0)}
                  </span>
                  <span className="text-sm text-muted-foreground">
                    /{plan.billingPeriod === "MONTHLY" ? "mo" : "yr"}
                  </span>
                </div>

                <ul className="flex flex-col gap-2 text-sm">
                  <Bullet>{plan.includedSeats} included seats</Bullet>
                  <Bullet>
                    {plan.currency} {Number(plan.extraSeatPrice).toFixed(0)} per additional seat
                  </Bullet>
                  {plan.features && typeof plan.features === "object"
                    ? Object.entries(plan.features as Record<string, unknown>)
                        .filter(([, v]) => Boolean(v))
                        .map(([k]) => <Bullet key={k}>{prettyFeature(k)}</Bullet>)
                    : null}
                </ul>

                <Button asChild className="mt-2">
                  <Link href="/signup">Start free trial</Link>
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <footer className="text-center text-sm text-muted-foreground">
        Questions? Reach us at{" "}
        <a href="mailto:sales@craxinno.com" className="underline">
          sales@craxinno.com
        </a>
        .
      </footer>
    </section>
  );
}

function Bullet({ children }: { children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-2">
      <span
        aria-hidden
        className="mt-0.5 inline-flex h-4 w-4 items-center justify-center text-emerald-600"
      >
        ✓
      </span>
      <span>{children}</span>
    </li>
  );
}

function prettyFeature(key: string): string {
  const map: Record<string, string> = {
    leads: "Leads CRM with Kanban",
    quotes: "Branded quotes + PDF",
    invoices: "Invoices + payment collection",
    projects: "Project delivery",
    clientPortal: "Client portal",
  };
  return map[key] ?? key.replace(/([A-Z])/g, " $1").replace(/^./, (s) => s.toUpperCase());
}
