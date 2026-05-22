import { notFound } from "next/navigation";

import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { getServerCaller } from "@/lib/trpc-caller";
import { isStripeConfigured } from "@/lib/payments/stripe";
import { isRazorpayConfigured } from "@/lib/payments/razorpay";
import { InvoiceStatus } from "@prisma/client";

import { PayButtons } from "./pay-buttons";

export const dynamic = "force-dynamic";

export default async function PublicInvoicePage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ paid?: string }>;
}): Promise<React.ReactElement> {
  const { token } = await params;
  const sp = await searchParams;
  const trpc = await getServerCaller();

  let invoice: Awaited<ReturnType<typeof trpc.invoices.publicGet>>;
  try {
    invoice = await trpc.invoices.publicGet({ token });
  } catch {
    notFound();
  }

  const pdfHref = `/api/pdf/invoice/${invoice.id}?token=${encodeURIComponent(token)}`;
  const isPaid = invoice.status === InvoiceStatus.PAID;

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-6 py-16">
      <header className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Invoice {invoice.invoiceNumber}
          </p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">{invoice.company.name}</h1>
          {invoice.company.gstin ? (
            <p className="text-xs text-muted-foreground">GSTIN: {invoice.company.gstin}</p>
          ) : null}
        </div>
        <Button asChild variant="outline">
          <a href={pdfHref} target="_blank" rel="noreferrer">
            Download PDF
          </a>
        </Button>
      </header>

      {sp.paid === "1" && !isPaid ? (
        <div className="rounded-md border border-amber-500/30 bg-amber-500/5 p-4 text-sm">
          We&rsquo;re confirming your payment with the processor. This page will update once we
          receive the confirmation webhook.
        </div>
      ) : null}

      {isPaid ? (
        <div className="rounded-md border border-emerald-500/30 bg-emerald-500/5 p-4 text-sm">
          Paid on {invoice.paidAt?.toLocaleDateString()}. Thank you.
        </div>
      ) : null}

      <Card>
        <CardContent className="flex flex-wrap items-start justify-between gap-6 p-6 text-sm">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Bill to
            </p>
            <p className="mt-1 font-medium">{invoice.contact.name}</p>
            {invoice.contact.organization ? <p>{invoice.contact.organization}</p> : null}
            {invoice.contact.email ? (
              <p className="text-xs text-muted-foreground">{invoice.contact.email}</p>
            ) : null}
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Issued
            </p>
            <p className="mt-1">{invoice.issuedAt.toLocaleDateString()}</p>
            <p className="mt-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Due
            </p>
            <p>{invoice.dueDate.toLocaleDateString()}</p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">Description</th>
                <th className="px-4 py-3 font-medium text-right">Qty</th>
                <th className="px-4 py-3 font-medium text-right">Unit</th>
                <th className="px-4 py-3 font-medium text-right">Tax</th>
                <th className="px-4 py-3 font-medium text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {invoice.items.map((i) => (
                <tr key={i.id}>
                  <td className="px-4 py-3">{i.description}</td>
                  <td className="px-4 py-3 text-right">{i.qty.toString()}</td>
                  <td className="px-4 py-3 text-right font-mono text-xs">
                    {invoice.currency} {i.unitPrice.toString()}
                  </td>
                  <td className="px-4 py-3 text-right text-xs">{i.taxRate.toString()}%</td>
                  <td className="px-4 py-3 text-right font-mono text-xs">
                    {invoice.currency} {i.total.toString()}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={4} className="px-4 py-3 text-right text-xs text-muted-foreground">
                  Subtotal
                </td>
                <td className="px-4 py-3 text-right font-mono text-xs">
                  {invoice.currency} {invoice.subtotal.toString()}
                </td>
              </tr>
              <tr>
                <td colSpan={4} className="px-4 py-2 text-right text-xs text-muted-foreground">
                  Tax
                </td>
                <td className="px-4 py-2 text-right font-mono text-xs">
                  {invoice.currency} {invoice.taxAmount.toString()}
                </td>
              </tr>
              <tr className="border-t">
                <td colSpan={4} className="px-4 py-3 text-right text-sm font-semibold">
                  Total
                </td>
                <td className="px-4 py-3 text-right font-mono text-sm font-semibold">
                  {invoice.currency} {invoice.total.toString()}
                </td>
              </tr>
            </tfoot>
          </table>
        </CardContent>
      </Card>

      {!isPaid ? (
        <PayButtons
          token={token}
          currency={invoice.currency}
          stripeEnabled={isStripeConfigured()}
          razorpayEnabled={isRazorpayConfigured()}
        />
      ) : null}
    </main>
  );
}
