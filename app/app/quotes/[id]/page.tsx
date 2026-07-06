import Link from "next/link";
import { notFound } from "next/navigation";

import { ActivityTimeline } from "@/components/activity-timeline";
import { AttachmentPanel } from "@/components/attachments/attachment-panel";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { db } from "@/lib/db";
import { resolveTenantFromRequest } from "@/lib/tenant-resolve";
import { getServerCaller } from "@/lib/trpc-caller";

import { QuoteBuilder } from "../quote-builder";
import { sendQuoteAction } from "../actions";

export const dynamic = "force-dynamic";

export default async function QuoteDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<React.ReactElement> {
  const { id } = await params;
  const [tenant, trpc] = await Promise.all([resolveTenantFromRequest(), getServerCaller()]);
  if (!tenant) notFound();

  // One parallel round-trip: the quote 404s independently of the side data.
  const [quote, contacts, projects, activity, company, attachments] = await Promise.all([
    trpc.quotes.get({ id }).catch(() => null),
    trpc.contacts.list(),
    trpc.projects.list(),
    trpc.activity.listForEntity({ entityType: "Quote", entityId: id }),
    db.$raw.company.findUnique({
      where: { id: tenant.companyId },
      select: { defaultCurrency: true },
    }),
    trpc.attachments.list({ quoteId: id }).catch(() => []),
  ]);
  if (!quote) notFound();

  const isDraft = quote.status === "DRAFT";
  const root = process.env.NEXT_PUBLIC_ROOT_DOMAIN ?? "localhost";
  const isLocal = process.env.NODE_ENV !== "production";
  const port = isLocal ? ":3000" : "";
  const proto = isLocal ? "http" : "https";
  const publicLink = quote.shareToken
    ? `${proto}://${root}${port}/q/${quote.shareToken}`
    : null;

  return (
    <div className="flex flex-col gap-8">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Quote {quote.quoteNumber}
          </h1>
          <p className="text-sm text-muted-foreground">
            {quote.status} · {quote.currency} {String(quote.total)} ·{" "}
            {quote.contact.name}
            {quote.contact.organization ? ` · ${quote.contact.organization}` : ""}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button asChild variant="outline">
            <Link href={`/api/pdf/quote/${quote.id}`} target="_blank">
              PDF preview
            </Link>
          </Button>
          {quote.status === "ACCEPTED" && !quote.project ? (
            <Button asChild>
              <Link href={`/projects/new?quoteId=${quote.id}`}>Create project</Link>
            </Button>
          ) : null}
          {quote.project ? (
            <Button asChild variant="outline">
              <Link href={`/projects/${quote.project.id}`}>Open project</Link>
            </Button>
          ) : null}
          {isDraft ? (
            <form
              action={async () => {
                "use server";
                await sendQuoteAction(quote.id);
              }}
            >
              <Button type="submit">Send quote</Button>
            </form>
          ) : null}
        </div>
      </div>

      {publicLink ? (
        <Card>
          <CardContent className="flex items-center justify-between p-4 text-sm">
            <div className="flex flex-col">
              <span className="font-medium">Public share link</span>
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
        <section className="flex flex-col gap-3">
          {isDraft ? (
            <QuoteBuilder
              contacts={contacts.map((c) => ({
                id: c.id,
                label: c.organization ? `${c.name} · ${c.organization}` : c.name,
              }))}
              projects={projects.map((p) => ({ id: p.id, label: p.name }))}
              defaultCurrency={company?.defaultCurrency ?? "USD"}
              initial={{
                id: quote.id,
                contactId: quote.contactId,
                projectId: quote.projectId,
                currency: quote.currency,
                validUntil: quote.validUntil?.toISOString().slice(0, 10) ?? null,
                notes: quote.notes,
                termsText: quote.termsText,
                items: quote.items.map((i) => ({
                  description: i.description,
                  qty: i.qty.toString(),
                  unitPrice: i.unitPrice.toString(),
                  taxRate: i.taxRate.toString(),
                })),
              }}
            />
          ) : (
            <ReadOnlyQuote quote={quote} />
          )}
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            Activity
          </h2>
          <ActivityTimeline items={activity} />
        </section>
      </div>

      <AttachmentPanel
        parent={{ quoteId: quote.id }}
        attachments={attachments}
        revalidate={`/app/quotes/${quote.id}`}
      />
    </div>
  );
}

function ReadOnlyQuote({
  quote,
}: {
  quote: Awaited<ReturnType<Awaited<ReturnType<typeof getServerCaller>>["quotes"]["get"]>>;
}) {
  return (
    <div className="flex flex-col gap-4">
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
              {quote.items.map((i) => (
                <tr key={i.id}>
                  <td className="px-3 py-2">{i.description}</td>
                  <td className="px-3 py-2 text-right">{i.qty.toString()}</td>
                  <td className="px-3 py-2 text-right font-mono text-xs">
                    {quote.currency} {i.unitPrice.toString()}
                  </td>
                  <td className="px-3 py-2 text-right text-xs">{i.taxRate.toString()}%</td>
                  <td className="px-3 py-2 text-right font-mono text-xs">
                    {quote.currency} {i.total.toString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
      <div className="ml-auto flex w-64 flex-col gap-2 rounded-md border p-4 text-sm">
        <div className="flex justify-between">
          <span>Subtotal</span>
          <span className="font-mono">
            {quote.currency} {quote.subtotal.toString()}
          </span>
        </div>
        <div className="flex justify-between">
          <span>Tax</span>
          <span className="font-mono">
            {quote.currency} {quote.taxAmount.toString()}
          </span>
        </div>
        <div className="mt-2 flex justify-between border-t pt-2 font-semibold">
          <span>Total</span>
          <span className="font-mono">
            {quote.currency} {quote.total.toString()}
          </span>
        </div>
      </div>
      {quote.notes ? (
        <Card>
          <CardContent className="p-4 text-sm">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Notes
            </p>
            <p className="mt-1 whitespace-pre-wrap">{quote.notes}</p>
          </CardContent>
        </Card>
      ) : null}
      {quote.termsText ? (
        <Card>
          <CardContent className="p-4 text-sm">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Terms
            </p>
            <p className="mt-1 whitespace-pre-wrap">{quote.termsText}</p>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
