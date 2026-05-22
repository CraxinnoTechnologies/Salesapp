import Link from "next/link";

import { DeltaBadge } from "@/components/analytics/delta-badge";
import { FunnelChart } from "@/components/analytics/funnel-chart";
import { Card, CardContent } from "@/components/ui/card";
import { getServerCaller } from "@/lib/trpc-caller";

export const dynamic = "force-dynamic";

const PERIODS = ["MONTH", "QUARTER", "YEAR", "ALL"] as const;

export default async function ConversionPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string }>;
}): Promise<React.ReactElement> {
  const sp = await searchParams;
  const period = (PERIODS as readonly string[]).includes(sp.period ?? "")
    ? (sp.period as (typeof PERIODS)[number])
    : "MONTH";

  const trpc = await getServerCaller();
  const data = await trpc.analytics.conversion({ period });

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-baseline justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Conversion funnel</h1>
          <p className="text-sm text-muted-foreground">
            {data.range.from.toLocaleDateString()} — {data.range.to.toLocaleDateString()}
          </p>
        </div>
        <PeriodSwitcher active={period} basePath="/analytics/conversion" />
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Kpi
          label="Leads created"
          value={data.totalLeads}
          previous={data.totalLeadsPrev}
        />
        <Kpi
          label="Wins this period"
          value={data.stages.find((s) => s.stage === "WON")?.count ?? 0}
          previous={data.stages.find((s) => s.stage === "WON")?.previousCount ?? 0}
        />
        <Kpi
          label="Win rate"
          value={data.wonRate}
          previous={data.wonRatePrev}
          suffix="%"
        />
      </div>

      <Card>
        <CardContent className="p-6">
          <FunnelChart
            data={data.stages.map((s) => ({ stage: s.stage, count: s.count }))}
          />
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">Stage</th>
                <th className="px-4 py-3 font-medium text-right">Count</th>
                <th className="px-4 py-3 font-medium text-right">From prev stage</th>
                <th className="px-4 py-3 font-medium text-right">vs previous period</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {data.stages.map((row) => (
                <tr key={row.stage}>
                  <td className="px-4 py-3 font-medium">{row.stage}</td>
                  <td className="px-4 py-3 text-right font-mono">{row.count}</td>
                  <td className="px-4 py-3 text-right text-xs text-muted-foreground">
                    {row.rateFromPrev.toFixed(1)}%
                  </td>
                  <td className="px-4 py-3 text-right">
                    <DeltaBadge value={row.deltaPct} />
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

function Kpi({
  label,
  value,
  previous,
  suffix,
}: {
  label: string;
  value: number;
  previous: number;
  suffix?: string;
}) {
  const delta = previous === 0 ? 0 : ((value - previous) / previous) * 100;
  return (
    <Card>
      <CardContent className="flex flex-col gap-2 p-6">
        <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {label}
        </span>
        <span className="text-3xl font-semibold">
          {value.toLocaleString()}
          {suffix ?? ""}
        </span>
        <DeltaBadge value={delta} />
      </CardContent>
    </Card>
  );
}

function PeriodSwitcher({
  active,
  basePath,
}: {
  active: string;
  basePath: string;
}): React.ReactElement {
  return (
    <div className="flex items-center gap-1 rounded-md border bg-muted/30 p-1">
      {PERIODS.map((p) => (
        <Link
          key={p}
          href={`${basePath}?period=${p}`}
          className={`rounded px-2 py-1 text-xs font-medium ${
            active === p ? "bg-background text-foreground shadow-sm" : "text-muted-foreground"
          }`}
        >
          {p}
        </Link>
      ))}
    </div>
  );
}
