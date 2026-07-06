import { headers } from "next/headers";
import { ExternalLink } from "lucide-react";
import { notFound } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { tenantBaseUrl } from "@/lib/redirects";
import { getServerCaller } from "@/lib/trpc-caller";
import { computeAccessState, type AccessState } from "@/server/services/billing";
import { CompanyStatus } from "@prisma/client";

import { suspendCompanyAction, unsuspendCompanyAction } from "../actions";

export const dynamic = "force-dynamic";

function accessBadge(state: AccessState): { label: string; tone: "ok" | "warn" | "blocked" } {
  switch (state.kind) {
    case "active":
      return { label: "Active", tone: "ok" };
    case "trial":
      return { label: `Trial — ${state.daysLeft}d left`, tone: "ok" };
    case "trial_ending_soon":
      return { label: `Trial ending — ${state.daysLeft}d left`, tone: "warn" };
    case "trial_expired":
      return { label: "Trial expired — app locked", tone: "blocked" };
    case "past_due":
      return { label: `Past due — ${state.daysLeft}d grace left`, tone: "warn" };
    case "blocked":
      return { label: `Blocked — ${state.reason}`, tone: "blocked" };
  }
}

const badgeClasses: Record<"ok" | "warn" | "blocked", string> = {
  ok: "bg-secondary text-secondary-foreground",
  warn: "border border-border text-foreground",
  blocked: "bg-destructive/10 text-destructive border border-destructive/40",
};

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

  // Build absolute tenant URLs from the current request's protocol/port so
  // they work in local dev (lvh.me:3000) and production alike.
  const h = await headers();
  const host = h.get("host") ?? "localhost:3000";
  const port = host.includes(":") ? host.split(":")[1]! : null;
  const protocol = h.get("x-forwarded-proto") ?? "http";
  const workspaceUrl = tenantBaseUrl(company.subdomain, { protocol, port });
  const urls = [
    { label: "Workspace", href: workspaceUrl },
    { label: "Login", href: `${workspaceUrl}login` },
    { label: "Client portal", href: `${workspaceUrl}client` },
  ];

  const companySuspended =
    company.status === CompanyStatus.SUSPENDED || company.status === CompanyStatus.CANCELLED;
  const access: AccessState = companySuspended
    ? { kind: "blocked", reason: "suspended" }
    : computeAccessState({
        status: company.subscription?.status ?? null,
        trialEndsAt: company.subscription?.trialEndsAt ?? null,
        currentPeriodEnd: company.subscription?.currentPeriodEnd ?? null,
      });
  const badge = accessBadge(access);

  const usage = [
    { label: "Users", value: company.users.length },
    { label: "Leads", value: company._count.leads },
    { label: "Contacts", value: company._count.contacts },
    { label: "Quotes", value: company._count.quotes },
    { label: "Invoices", value: company._count.invoices },
    { label: "Projects", value: company._count.projects },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-start justify-between gap-4">
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-semibold tracking-tight">{company.name}</h1>
            <span
              className={`rounded-full px-2 py-0.5 text-xs font-medium ${badgeClasses[badge.tone]}`}
            >
              {badge.label}
            </span>
          </div>
          <p className="text-sm text-muted-foreground">
            <span className="font-mono">{company.subdomain}</span>
            {company.country ? ` · ${company.country}` : null} · created{" "}
            {company.createdAt.toLocaleDateString()} · status {company.status}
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

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        {usage.map((u) => (
          <Card key={u.label}>
            <CardContent className="p-4">
              <p className="text-xs uppercase text-muted-foreground">{u.label}</p>
              <p className="text-2xl font-semibold tabular-nums">{u.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Workspace URLs</CardTitle>
            <CardDescription>Where this tenant lives</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {urls.map((u) => (
              <p key={u.label} className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">{u.label}</span>
                <a
                  href={u.href}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-mono text-xs underline-offset-4 hover:underline"
                >
                  {u.href.replace(/^https?:\/\//, "")}
                  <ExternalLink className="size-3" aria-hidden />
                </a>
              </p>
            ))}
          </CardContent>
        </Card>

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
                  Plan price:{" "}
                  <span className="text-foreground">
                    {company.subscription.plan.currency}{" "}
                    {company.subscription.plan.basePrice.toString()} /{" "}
                    {company.subscription.plan.billingPeriod.toLowerCase()}
                  </span>
                </p>
                <p>
                  Seats:{" "}
                  <span className="text-foreground">
                    {company.subscription.seatCount} ({company.subscription.plan.includedSeats}{" "}
                    included, extra at {company.subscription.plan.currency}{" "}
                    {company.subscription.plan.extraSeatPrice.toString()})
                  </span>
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
                {company.subscription.cancelAt ? (
                  <p>
                    Cancels:{" "}
                    <span className="text-foreground">
                      {company.subscription.cancelAt.toLocaleDateString()}
                    </span>
                  </p>
                ) : null}
              </>
            ) : (
              <p>This tenant has no subscription record — app access is blocked.</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Billing identity</CardTitle>
            <CardDescription>Payment provider linkage</CardDescription>
          </CardHeader>
          <CardContent className="space-y-1 text-sm text-muted-foreground">
            <p>
              Stripe customer:{" "}
              <span className="font-mono text-xs text-foreground">
                {company.stripeCustomerId ?? "—"}
              </span>
            </p>
            <p>
              Stripe subscription:{" "}
              <span className="font-mono text-xs text-foreground">
                {company.subscription?.stripeSubscriptionId ?? "—"}
              </span>
            </p>
            <p>
              Razorpay customer:{" "}
              <span className="font-mono text-xs text-foreground">
                {company.razorpayCustomerId ?? "—"}
              </span>
            </p>
            <p>
              Razorpay subscription:{" "}
              <span className="font-mono text-xs text-foreground">
                {company.subscription?.razorpaySubscriptionId ?? "—"}
              </span>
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
