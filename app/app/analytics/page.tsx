import Link from "next/link";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const dynamic = "force-dynamic";

const TILES = [
  {
    href: "/analytics/conversion",
    title: "Conversion funnel",
    description: "Stage-by-stage rates with period-over-period delta.",
  },
  {
    href: "/analytics/revenue",
    title: "Revenue trends",
    description: "Monthly realised + pipeline by currency. MoM / QoQ / YoY.",
  },
  {
    href: "/analytics/leaderboard",
    title: "Leaderboard",
    description: "Per-rep leads, wins, and revenue closed.",
  },
];

export default function AnalyticsIndex(): React.ReactElement {
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Analytics</h1>
        <p className="text-sm text-muted-foreground">Sales pipeline, revenue and team performance.</p>
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {TILES.map((t) => (
          <Link key={t.href} href={t.href} className="block transition-colors hover:bg-muted/30">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">{t.title}</CardTitle>
                <CardDescription>{t.description}</CardDescription>
              </CardHeader>
              <CardContent className="pb-6 text-xs text-muted-foreground">View →</CardContent>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
