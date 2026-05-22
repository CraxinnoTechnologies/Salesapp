import Link from "next/link";

import { Card, CardContent } from "@/components/ui/card";
import { getServerCaller } from "@/lib/trpc-caller";

export const dynamic = "force-dynamic";

const PERIODS = ["MONTH", "QUARTER", "YEAR", "ALL"] as const;

export default async function LeaderboardPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string }>;
}): Promise<React.ReactElement> {
  const sp = await searchParams;
  const period = (PERIODS as readonly string[]).includes(sp.period ?? "")
    ? (sp.period as (typeof PERIODS)[number])
    : "MONTH";

  const trpc = await getServerCaller();
  const board = await trpc.analytics.leaderboard({ period });

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-baseline justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Leaderboard</h1>
          <p className="text-sm text-muted-foreground">
            {board.range.from.toLocaleDateString()} — {board.range.to.toLocaleDateString()}
          </p>
        </div>
        <div className="flex items-center gap-1 rounded-md border bg-muted/30 p-1">
          {PERIODS.map((p) => (
            <Link
              key={p}
              href={`/analytics/leaderboard?period=${p}`}
              className={`rounded px-2 py-1 text-xs font-medium ${
                period === p ? "bg-background text-foreground shadow-sm" : "text-muted-foreground"
              }`}
            >
              {p}
            </Link>
          ))}
        </div>
      </div>

      <Card>
        <CardContent className="p-0">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium w-12">#</th>
                <th className="px-4 py-3 font-medium">Rep</th>
                <th className="px-4 py-3 font-medium text-right">Leads</th>
                <th className="px-4 py-3 font-medium text-right">Wins</th>
                <th className="px-4 py-3 font-medium text-right">Win rate</th>
                <th className="px-4 py-3 font-medium text-right">Revenue</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {board.rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                    No activity in this period yet.
                  </td>
                </tr>
              ) : null}
              {board.rows.map((row, i) => {
                const rate = row.leadsCreated === 0 ? 0 : (row.leadsWon / row.leadsCreated) * 100;
                const revenueParts = Object.entries(row.revenueByCurrency);
                return (
                  <tr key={row.userId}>
                    <td className="px-4 py-3 font-mono text-muted-foreground">{i + 1}</td>
                    <td className="px-4 py-3">
                      <div className="font-medium">{row.name}</div>
                      <div className="text-xs text-muted-foreground">{row.email}</div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono">{row.leadsCreated}</td>
                    <td className="px-4 py-3 text-right font-mono">{row.leadsWon}</td>
                    <td className="px-4 py-3 text-right text-xs text-muted-foreground">
                      {rate.toFixed(1)}%
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs">
                      {revenueParts.length === 0
                        ? "—"
                        : revenueParts
                            .map(([cur, amt]) => `${cur} ${amt.toFixed(2)}`)
                            .join(" · ")}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
