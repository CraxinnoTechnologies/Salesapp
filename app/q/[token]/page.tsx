import { notFound } from "next/navigation";

import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { getServerCaller } from "@/lib/trpc-caller";
import { QuoteStatus } from "@prisma/client";

import { AcceptButtons } from "./accept-buttons";

export const dynamic = "force-dynamic";

export default async function PublicQuotePage({
  params,
}: {
  params: Promise<{ token: string }>;
}): Promise<React.ReactElement> {
  const { token } = await params;
  const trpc = await getServerCaller();

  let quote: Awaited<ReturnType<typeof trpc.quotes.publicGet>>;
  try {
    quote = await trpc.quotes.publicGet({ token });
  } catch {
    notFound();
  }

  const canAct = quote.status === QuoteStatus.SENT || quote.status === QuoteStatus.VIEWED;
  const pdfHref = `/api/pdf/quote/${quote.id}?token=${encodeURIComponent(token)}`;

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-6 py-16">
      <header className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Quote {quote.quoteNumber}
          </p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">{quote.company.name}</h1>
          {quote.company.gstin ? (
            <p className="text-xs text-muted-foreground">GSTIN: {quote.company.gstin}</p>
          ) : null}
        </div>
        <Button asChild variant="outline">
          <a href={pdfHref} target="_blank" rel="noreferrer">
            Download PDF
          </a>
        </Button>
      </header>

      <Card>
        <CardContent className="flex flex-wrap items-start justify-between gap-6 p-6 text-sm">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Prepared for
            </p>
            <p className="mt-1 font-medium">{quote.contact.name}</p>
            {quote.contact.organization ? <p>{quote.contact.organization}</p> : null}
            {quote.contact.email ? <p className="text-xs text-muted-foreground">{quote.contact.email}</p> : null}
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Status
            </p>
            <p className="mt-1 font-medium">{quote.status}</p>
            {quote.validUntil ? (
              <>
                <p className="mt-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Valid until
                </p>
                <p>{quote.validUntil.toLocaleDateString()}</p>
              </>
            ) : null}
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
              {quote.items.map((i) => (
                <tr key={i.id}>
                  <td className="px-4 py-3">{i.description}</td>
                  <td className="px-4 py-3 text-right">{i.qty.toString()}</td>
                  <td className="px-4 py-3 text-right font-mono text-xs">
                    {quote.currency} {i.unitPrice.toString()}
                  </td>
                  <td className="px-4 py-3 text-right text-xs">{i.taxRate.toString()}%</td>
                  <td className="px-4 py-3 text-right font-mono text-xs">
                    {quote.currency} {i.total.toString()}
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
                  {quote.currency} {quote.subtotal.toString()}
                </td>
              </tr>
              <tr>
                <td colSpan={4} className="px-4 py-2 text-right text-xs text-muted-foreground">
                  Tax
                </td>
                <td className="px-4 py-2 text-right font-mono text-xs">
                  {quote.currency} {quote.taxAmount.toString()}
                </td>
              </tr>
              <tr className="border-t">
                <td colSpan={4} className="px-4 py-3 text-right text-sm font-semibold">
                  Total
                </td>
                <td className="px-4 py-3 text-right font-mono text-sm font-semibold">
                  {quote.currency} {quote.total.toString()}
                </td>
              </tr>
            </tfoot>
          </table>
        </CardContent>
      </Card>

      {quote.notes ? (
        <Card>
          <CardContent className="p-6 text-sm">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Notes
            </p>
            <p className="mt-2 whitespace-pre-wrap">{quote.notes}</p>
          </CardContent>
        </Card>
      ) : null}

      {quote.termsText ? (
        <Card>
          <CardContent className="p-6 text-sm">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Terms
            </p>
            <p className="mt-2 whitespace-pre-wrap">{quote.termsText}</p>
          </CardContent>
        </Card>
      ) : null}

      {canAct ? (
        <AcceptButtons token={token} />
      ) : (
        <Card>
          <CardContent className="p-4 text-sm text-muted-foreground">
            This quote is {quote.status.toLowerCase()}. Contact {quote.company.name} if you have
            questions.
          </CardContent>
        </Card>
      )}
    </main>
  );
}
