import { notFound } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getServerCaller } from "@/lib/trpc-caller";
import { CompanyStatus } from "@prisma/client";

import { suspendCompanyAction, unsuspendCompanyAction } from "../actions";

export const dynamic = "force-dynamic";

export default async function CompanyDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<React.ReactElement> {
  const { id } = await params;
  const trpc = await getServerCaller();
  let company: Awaited<ReturnType<typeof trpc.admin.companies.get>>;
  try {
    company = await trpc.admin.companies.get({ id });
  } catch {
    notFound();
  }
  if (!company) notFound();

  const isActive = company.status === CompanyStatus.ACTIVE;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{company.name}</h1>
          <p className="text-sm text-muted-foreground">
            <span className="font-mono">{company.subdomain}</span>
            {company.country ? ` · ${company.country}` : null} · created{" "}
            {company.createdAt.toLocaleDateString()}
          </p>
        </div>
        <form
          action={async () => {
            "use server";
            if (isActive) {
              await suspendCompanyAction(company.id);
            } else {
              await unsuspendCompanyAction(company.id);
            }
          }}
        >
          <Button type="submit" variant={isActive ? "destructive" : "default"}>
            {isActive ? "Suspend" : "Reactivate"}
          </Button>
        </form>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Subscription</CardTitle>
            <CardDescription>
              {company.subscription
                ? `${company.subscription.plan.name} · ${company.subscription.status}`
                : "No subscription"}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-1 text-sm text-muted-foreground">
            {company.subscription ? (
              <>
                <p>
                  Seats: <span className="text-foreground">{company.subscription.seatCount}</span>
                </p>
                <p>
                  Currency:{" "}
                  <span className="text-foreground">{company.subscription.currency}</span>
                </p>
                {company.subscription.trialEndsAt ? (
                  <p>
                    Trial ends:{" "}
                    <span className="text-foreground">
                      {company.subscription.trialEndsAt.toLocaleDateString()}
                    </span>
                  </p>
                ) : null}
                <p>
                  Period:{" "}
                  <span className="text-foreground">
                    {company.subscription.currentPeriodStart.toLocaleDateString()} →{" "}
                    {company.subscription.currentPeriodEnd.toLocaleDateString()}
                  </span>
                </p>
                <p>
                  Stripe sub:{" "}
                  <span className="font-mono text-xs">
                    {company.subscription.stripeSubscriptionId ?? "—"}
                  </span>
                </p>
              </>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Billing identity</CardTitle>
            <CardDescription>Stripe customer linkage</CardDescription>
          </CardHeader>
          <CardContent className="space-y-1 text-sm text-muted-foreground">
            <p>
              Stripe customer:{" "}
              <span className="font-mono text-xs">{company.stripeCustomerId ?? "—"}</span>
            </p>
            <p>
              GSTIN: <span className="text-foreground">{company.gstin ?? "—"}</span>
            </p>
            <p>
              Default currency:{" "}
              <span className="text-foreground">{company.defaultCurrency}</span>
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Users ({company.users.length})</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">Name</th>
                <th className="px-4 py-3 font-medium">Email</th>
                <th className="px-4 py-3 font-medium">Roles</th>
                <th className="px-4 py-3 font-medium">Joined</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {company.users.map((u) => (
                <tr key={u.id}>
                  <td className="px-4 py-3">{u.name}</td>
                  <td className="px-4 py-3 font-mono text-xs">{u.email}</td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">{u.roles.join(", ")}</td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">
                    {u.createdAt.toLocaleDateString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
