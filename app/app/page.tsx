import Link from "next/link";

import { DeltaBadge } from "@/components/analytics/delta-badge";
import { OnboardingBanner } from "@/components/onboarding-banner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { resolveTenantFromRequest } from "@/lib/tenant-resolve";
import { getServerCaller } from "@/lib/trpc-caller";
import { Role } from "@prisma/client";

export const dynamic = "force-dynamic";

export default async function TenantDashboardPage(): Promise<React.ReactElement> {
  const session = await auth();

  const isManagerPlus =
    session?.user.roles.includes(Role.COMPANY_ADMIN) ||
    session?.user.roles.includes(Role.MANAGER) ||
    session?.user.roles.includes(Role.SUPER_ADMIN);

  const isSalesRep = session?.user.roles.includes(Role.SALES_REP);

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          Welcome back{session?.user.name ? `, ${session.user.name.split(" ")[0]}` : ""}
        </h1>
        <p className="text-sm text-muted-foreground">
          {isManagerPlus ? "Workspace overview" : isSalesRep ? "Your pipeline" : "Your workspace"}
        </p>
      </div>

      {isManagerPlus ? <ManagerOverview /> : null}
      {isSalesRep && !isManagerPlus ? <RepOverview /> : null}
    </div>
  );
}

async function ManagerOverview(): Promise<React.ReactElement> {
  // tRPC procedures set tenant context via the companyProcedure middleware,
  // but raw `db.*` calls from a Server Component don't — so the onboarding
  // counts use `$raw` with an explicit companyId pulled from the same header
  // the layout already validated.
  const [trpc, tenant] = await Promise.all([getServerCaller(), resolveTenantFromRequest()]);
  const companyId = tenant?.companyId;

  const [conversion, revenue, onboarding, twoFa] = await Promise.all([
    trpc.analytics.conversion({ period: "MONTH" }),
    trpc.analytics.revenue({ months: 12 }),
    companyId
      ? Promise.all([
          db.$raw.contact.count({ where: { companyId } }),
          db.$raw.lead.count({ where: { companyId } }),
          db.$raw.quote.count({ where: { companyId } }),
          db.$raw.project.count({ where: { companyId } }),
        ]).then(([contacts, leads, quotes, projects]) => ({ contacts, leads, quotes, projects }))
      : Promise.resolve({ contacts: 0, leads: 0, quotes: 0, projects: 0 }),
    trpc.twoFactor.status(),
  ]);

  const wonThisMonth = conversion.stages.find((s) => s.stage === "WON")?.count ?? 0;
  const wonPrev = conversion.stages.find((s) => s.stage === "WON")?.previousCount ?? 0;

  const primaryCurrency = revenue.series[0]?.currency ?? "USD";
  const primarySeries = revenue.series[0];
  const lastMonth = primarySeries?.months[primarySeries.months.length - 1]?.realised ?? 0;
  const momPct = revenue.comparisons[primaryCurrency]?.mom ?? 0;

  const steps = [
    { label: "Invite a teammate", href: "/settings/team", done: false }, // best-effort — team-size lookup is in the team router
    { label: "Add your first contact", href: "/contacts/new", done: onboarding.contacts > 0 },
    { label: "Create a lead", href: "/leads/new", done: onboarding.leads > 0 },
    { label: "Send your first quote", href: "/quotes/new", done: onboarding.quotes > 0 },
    { label: "Start a project", href: "/projects/new", done: onboarding.projects > 0 },
    { label: "Enroll in 2FA", href: "/settings/security", done: twoFa.enabled },
  ];

  return (
    <>
      <OnboardingBanner steps={steps} />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
        <Kpi
          label="Leads (30d)"
          value={String(conversion.totalLeads)}
          delta={
            conversion.totalLeadsPrev === 0
              ? 0
              : ((conversion.totalLeads - conversion.totalLeadsPrev) / conversion.totalLeadsPrev) * 100
          }
        />
        <Kpi
          label="Won (30d)"
          value={String(wonThisMonth)}
          delta={wonPrev === 0 ? 0 : ((wonThisMonth - wonPrev) / wonPrev) * 100}
        />
        <Kpi
          label="Win rate (30d)"
          value={`${conversion.wonRate.toFixed(1)}%`}
          delta={conversion.wonRatePrev === 0 ? 0 : conversion.wonRate - conversion.wonRatePrev}
        />
        <Kpi
          label={`Revenue (${primaryCurrency}, last month)`}
          value={lastMonth.toFixed(2)}
          delta={momPct}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Link href="/analytics/conversion">
          <Card className="transition-colors hover:bg-muted/30">
            <CardHeader>
              <CardTitle className="text-base">Conversion funnel</CardTitle>
              <CardDescription>Stage-by-stage rates and deltas.</CardDescription>
            </CardHeader>
          </Card>
        </Link>
        <Link href="/analytics/revenue">
          <Card className="transition-colors hover:bg-muted/30">
            <CardHeader>
              <CardTitle className="text-base">Revenue trends</CardTitle>
              <CardDescription>MoM, QoQ, YoY by currency.</CardDescription>
            </CardHeader>
          </Card>
        </Link>
        <Link href="/analytics/leaderboard">
          <Card className="transition-colors hover:bg-muted/30">
            <CardHeader>
              <CardTitle className="text-base">Leaderboard</CardTitle>
              <CardDescription>Per-rep leads, wins, revenue.</CardDescription>
            </CardHeader>
          </Card>
        </Link>
      </div>
    </>
  );
}

async function RepOverview(): Promise<React.ReactElement> {
  const trpc = await getServerCaller();
  const [personal, conversion] = await Promise.all([
    trpc.analytics.personal({ period: "MONTH" }),
    trpc.analytics.conversion({ period: "MONTH" }),
  ]);

  const winRate =
    personal.leadsCreated === 0 ? 0 : (personal.leadsWon / personal.leadsCreated) * 100;

  return (
    <>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
        <Kpi label="Your leads (30d)" value={String(personal.leadsCreated)} />
        <Kpi label="Your wins (30d)" value={String(personal.leadsWon)} />
        <Kpi label="Win rate (30d)" value={`${winRate.toFixed(1)}%`} />
        <Kpi
          label="Revenue you closed"
          value={
            Object.entries(personal.revenueByCurrency)
              .map(([c, a]) => `${c} ${a.toFixed(2)}`)
              .join(" · ") || "—"
          }
        />
      </div>
      <Card>
        <CardContent className="p-6 text-sm text-muted-foreground">
          Team funnel this period: {conversion.totalLeads} leads,{" "}
          {conversion.stages.find((s) => s.stage === "WON")?.count ?? 0} wins, win rate{" "}
          {conversion.wonRate.toFixed(1)}%.
        </CardContent>
      </Card>
    </>
  );
}

function Kpi({
  label,
  value,
  delta,
}: {
  label: string;
  value: string;
  delta?: number;
}): React.ReactElement {
  return (
    <Card>
      <CardContent className="flex flex-col gap-2 p-6">
        <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {label}
        </span>
        <span className="text-2xl font-semibold">{value}</span>
        {typeof delta === "number" ? <DeltaBadge value={delta} /> : null}
      </CardContent>
    </Card>
  );
}
