import Link from "next/link";

import { Card, CardContent } from "@/components/ui/card";
import { getServerCaller } from "@/lib/trpc-caller";

export const dynamic = "force-dynamic";

export default async function SubscriptionsPage(): Promise<React.ReactElement> {
  const trpc = await getServerCaller();
  const subs = await trpc.admin.subscriptions.list();

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Subscriptions</h1>
        <p className="text-sm text-muted-foreground">
          Every tenant&rsquo;s subscription state, fed by Stripe webhooks.
        </p>
      </div>

      <Card>
        <CardContent className="p-0">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">Company</th>
                <th className="px-4 py-3 font-medium">Plan</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Seats</th>
                <th className="px-4 py-3 font-medium">Currency</th>
                <th className="px-4 py-3 font-medium">Trial ends</th>
                <th className="px-4 py-3 font-medium">Period end</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {subs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">
                    No subscriptions yet.
                  </td>
                </tr>
              ) : null}
              {subs.map((s) => (
                <tr key={s.id}>
                  <td className="px-4 py-3 font-medium">
                    <Link
                      href={`/admin/companies/${s.company.id}`}
                      className="hover:underline"
                    >
                      {s.company.name}
                    </Link>
                    <div className="font-mono text-xs text-muted-foreground">
                      {s.company.subdomain}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs">{s.plan.name}</td>
                  <td className="px-4 py-3 text-xs">{s.status}</td>
                  <td className="px-4 py-3 text-xs">{s.seatCount}</td>
                  <td className="px-4 py-3 text-xs">{s.currency}</td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">
                    {s.trialEndsAt?.toLocaleDateString() ?? "—"}
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">
                    {s.currentPeriodEnd.toLocaleDateString()}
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
