import Link from "next/link";
import { notFound } from "next/navigation";

import { ActivityTimeline } from "@/components/activity-timeline";
import { AttachmentPanel } from "@/components/attachments/attachment-panel";

import { sendInvoiceAction, setInvoiceMilestoneAction } from "../actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { db } from "@/lib/db";
import { resolveTenantFromRequest } from "@/lib/tenant-resolve";
import { getServerCaller } from "@/lib/trpc-caller";

export const dynamic = "force-dynamic";

export default async function InvoiceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<React.ReactElement> {
  const { id } = await params;
  const [tenant, trpc] = await Promise.all([resolveTenantFromRequest(), getServerCaller()]);
  if (!tenant) notFound();

  const [invoice, activity, attachments, openMilestones] = await Promise.all([
    trpc.invoices.get({ id }).catch(() => null),
    trpc.activity.listForEntity({ entityType: "Invoice", entityId: id }),
    trpc.attachments.list({ invoiceId: id }).catch(() => []),
    // Milestones this invoice could be linked to (unbilled, this tenant) —
    // narrowed to the invoice's project below once the invoice is loaded.
    db.$raw.milestone.findMany({
      where: { project: { companyId: tenant.companyId }, invoice: null },
      orderBy: { order: "asc" },
      select: { id: true, title: true, projectId: true, project: { select: { name: true } } },
    }),
  ]);
  if (!invoice) notFound();

  const linkableMilestones = invoice.projectId
    ? openMilestones.filter((m) => m.projectId === invoice.projectId)
    : openMilestones;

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
          {invoice.milestone ? (
            <p className="text-xs text-muted-foreground">
              For milestone:{" "}
              <Link
                href={`/projects/${invoice.milestone.projectId}/milestones`}
                className="hover:underline"
              >
                {invoice.milestone.title}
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
          {invoice.status === "DRAFT" ? (
            <form
              action={async () => {
                "use server";
                await sendInvoiceAction(invoice.id);
              }}
            >
              <Button type="submit">Send invoice</Button>
            </form>
          ) : null}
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

      {linkableMilestones.length > 0 || invoice.milestone ? (
        <Card>
          <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
            <div className="flex flex-col">
              <span className="font-medium">Milestone billing</span>
              <span className="text-xs text-muted-foreground">
                {invoice.milestone
                  ? `Currently linked to “${invoice.milestone.title}”.`
                  : "Tie this invoice to a project milestone."}
              </span>
            </div>
            <form
              action={setInvoiceMilestoneAction.bind(null, invoice.id)}
              className="flex items-center gap-2"
            >
              <select
                name="milestoneId"
                defaultValue={invoice.milestone?.id ?? ""}
                className="h-9 max-w-72 rounded-md border border-input bg-transparent px-3 text-sm"
              >
                <option value="">— No milestone —</option>
                {invoice.milestone ? (
                  <option value={invoice.milestone.id}>{invoice.milestone.title} (current)</option>
                ) : null}
                {linkableMilestones.map((m) => (
                  <option key={m.id} value={m.id}>
                    {invoice.projectId ? m.title : `${m.project.name} — ${m.title}`}
                  </option>
                ))}
              </select>
              <Button type="submit" variant="outline" size="sm">
                Save
              </Button>
            </form>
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

      <AttachmentPanel
        parent={{ invoiceId: invoice.id }}
        attachments={attachments}
        revalidate={`/app/invoices/${invoice.id}`}
      />
    </div>
  );
}
