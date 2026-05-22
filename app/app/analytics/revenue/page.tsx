import { DeltaBadge } from "@/components/analytics/delta-badge";
import { RevenueChart } from "@/components/analytics/revenue-chart";
import { Card, CardContent } from "@/components/ui/card";
import { getServerCaller } from "@/lib/trpc-caller";

export const dynamic = "force-dynamic";

export default async function RevenuePage(): Promise<React.ReactElement> {
  const trpc = await getServerCaller();
  const { series, comparisons } = await trpc.analytics.revenue({ months: 12 });

  if (series.length === 0) {
    return (
      <div className="flex flex-col gap-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Revenue trends</h1>
          <p className="text-sm text-muted-foreground">No invoices yet — try sending a quote.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Revenue trends</h1>
        <p className="text-sm text-muted-foreground">
          Trailing 12 months, by currency. Realised = paid invoices. Pipeline = sent and unpaid.
        </p>
      </div>

      {series.map((s) => {
        const cmp = comparisons[s.currency];
        return (
          <section key={s.currency} className="flex flex-col gap-4">
            <div className="flex items-baseline justify-between">
              <h2 className="text-lg font-semibold">{s.currency}</h2>
              <div className="flex items-center gap-3 text-xs text-muted-foreground">
                <span>
                  Realised: <span className="font-mono">{s.totals.realised.toFixed(2)}</span>
                </span>
                <span>
                  Pipeline: <span className="font-mono">{s.totals.pipeline.toFixed(2)}</span>
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <DeltaCard label="Month over month" value={cmp?.mom ?? 0} />
              <DeltaCard label="Quarter over quarter" value={cmp?.qoq ?? 0} />
              <DeltaCard label="Year over year" value={cmp?.yoy ?? 0} />
            </div>

            <Card>
              <CardContent className="p-6">
                <RevenueChart data={s.months} currency={s.currency} />
              </CardContent>
            </Card>
          </section>
        );
      })}
    </div>
  );
}

function DeltaCard({ label, value }: { label: string; value: number }) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-2 p-6">
        <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {label}
        </span>
        <DeltaBadge value={value} />
      </CardContent>
    </Card>
  );
}
