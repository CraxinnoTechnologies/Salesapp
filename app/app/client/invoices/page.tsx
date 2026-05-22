import Link from "next/link";

import { Card, CardContent } from "@/components/ui/card";
import { getServerCaller } from "@/lib/trpc-caller";

export const dynamic = "force-dynamic";

export default async function ClientInvoicesPage(): Promise<React.ReactElement> {
  const trpc = await getServerCaller();
  const invoices = await trpc.invoices.listMine();

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Your invoices</h1>
        <p className="text-sm text-muted-foreground">{invoices.length} total</p>
      </div>
      <Card>
        <CardContent className="p-0">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">Number</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Total</th>
                <th className="px-4 py-3 font-medium">Due</th>
                <th className="px-4 py-3 font-medium">Paid</th>
                <th className="px-4 py-3 font-medium" />
              </tr>
            </thead>
            <tbody className="divide-y">
              {invoices.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                    No invoices yet.
                  </td>
                </tr>
              ) : null}
              {invoices.map((inv) => (
                <tr key={inv.id} className="hover:bg-muted/30">
                  <td className="px-4 py-3 font-mono text-xs">{inv.invoiceNumber}</td>
                  <td className="px-4 py-3 text-xs">{inv.status}</td>
                  <td className="px-4 py-3 font-mono text-xs">
                    {inv.currency} {String(inv.total)}
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">
                    {inv.dueDate.toLocaleDateString()}
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">
                    {inv.paidAt?.toLocaleDateString() ?? "—"}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {inv.shareToken ? (
                      <Link href={`/i/${inv.shareToken}`} className="text-xs underline">
                        View &amp; pay
                      </Link>
                    ) : null}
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
