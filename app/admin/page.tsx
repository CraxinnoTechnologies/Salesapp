import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getServerCaller } from "@/lib/trpc-caller";

export const dynamic = "force-dynamic";

function formatMrr(mrr: Record<string, number>): string {
  const entries = Object.entries(mrr);
  if (entries.length === 0) return "—";
  return entries.map(([cur, val]) => `${cur} ${val.toFixed(0)}`).join(" · ");
}

export default async function AdminHomePage(): Promise<React.ReactElement> {
  const trpc = await getServerCaller();
  const counts = await trpc.admin.dashboard.counts();

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Platform overview</h1>
        <p className="text-sm text-muted-foreground">
          Live counts. Phase 5 wires the full revenue analytics.
        </p>
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Companies</CardTitle>
            <CardDescription>Active tenants</CardDescription>
          </CardHeader>
          <CardContent className="text-3xl font-semibold">{counts.activeCompanies}</CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>MRR (paid)</CardTitle>
            <CardDescription>Sum of base + per-seat on ACTIVE subscriptions</CardDescription>
          </CardHeader>
          <CardContent className="text-3xl font-semibold">{formatMrr(counts.mrr)}</CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>In trial</CardTitle>
            <CardDescription>14-day cohort</CardDescription>
          </CardHeader>
          <CardContent className="text-3xl font-semibold">{counts.trialingSubs}</CardContent>
        </Card>
      </div>

      {counts.pastDueSubs > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>Past-due subscriptions</CardTitle>
            <CardDescription>
              {counts.pastDueSubs} subscription(s) failed payment and are in grace.
            </CardDescription>
          </CardHeader>
        </Card>
      ) : null}
    </div>
  );
}
