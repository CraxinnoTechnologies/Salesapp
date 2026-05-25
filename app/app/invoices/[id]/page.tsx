import Link from "next/link";
import { notFound } from "next/navigation";

import { ActivityTimeline } from "@/components/activity-timeline";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { getServerCaller } from "@/lib/trpc-caller";

export const dynamic = "force-dynamic";

export default async function InvoiceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<React.ReactElement> {
  const { id } = await params;
  const trpc = await getServerCaller();

  let invoice: Awaited<ReturnType<typeof trpc.invoices.get>>;
  try {
    invoice = await trpc.invoices.get({ id });
  } catch {
    notFound();
  }
  const activity = await trpc.activity.listForEntity({
    entityType: "Invoice",
    entityId: id,
  });

  const root = process.env.NEXT_PUBLIC_ROOT_DOMAIN ?? "localhost";
  const isLocal = process.env.NODE_ENV !== "production";
  const port = isLocal ? ":3000" : "";
  const proto = isLocal ? "http" : "https";
  const publicLink = invoice.shareToken
    ? `${proto}://${root}${port}/i/${invoice.shareToken}`
    : null;

  return (
    <div className="flex flex-col gap-8">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Invoice {invoice.invoiceNumber}
          </h1>
          <p className="text-sm text-muted-foreground">
            {invoice.status} · {invoice.currency} {String(invoice.total)} ·{" "}
            {invoice.contact.name}
            {invoice.contact.organization ? ` · ${invoice.contact.organization}` : ""}
          </p>
          {invoice.quote ? (
            <p className="text-xs text-muted-foreground">
              From quote:{" "}
              <Link href={`/quotes/${invoice.quote.id}`} className="font-mono hover:underline">
                {invoice.quote.quoteNumber}
              </Link>
            </p>
          ) : null}
        </div>
        <div className="flex items-center gap-2">
          <Button asChild variant="outline">
            <Link href={`/api/pdf/invoice/${invoice.id}`} target="_blank">
              PDF preview
            </Link>
          </Button>
        </div>
      </div>

      {publicLink ? (
        <Card>
          <CardContent className="flex items-center justify-between p-4 text-sm">
            <div className="flex flex-col">
              <span className="font-medium">Public payment link</span>
              <code className="font-mono text-xs text-muted-foreground">{publicLink}</code>
            </div>
            <Button asChild variant="ghost" size="sm">
              <a href={publicLink} target="_blank" rel="noreferrer">
                Open
              </a>
            </Button>
          </CardContent>
        </Card>
      ) : null}

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[2fr_1fr]">
        <Card>
          <CardContent className="p-0">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 font-medium">Description</th>
                  <th className="px-3 py-2 font-medium text-right">Qty</th>
                  <th className="px-3 py-2 font-medium text-right">Unit</th>
                  <th className="px-3 py-2 font-medium text-right">Tax</th>
                  <th className="px-3 py-2 font-medium text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {invoice.items.map((i) => (
                  <tr key={i.id}>
                    <td className="px-3 py-2">{i.description}</td>
                    <td className="px-3 py-2 text-right">{i.qty.toString()}</td>
                    <td className="px-3 py-2 text-right font-mono text-xs">
                      {invoice.currency} {i.unitPrice.toString()}
                    </td>
                    <td className="px-3 py-2 text-right text-xs">{i.taxRate.toString()}%</td>
                    <td className="px-3 py-2 text-right font-mono text-xs">
                      {invoice.currency} {i.total.toString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>

        <section className="flex flex-col gap-3">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            Activity
          </h2>
          <ActivityTimeline items={activity} />
        </section>
      </div>
    </div>
  );
}
