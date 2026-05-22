import Link from "next/link";

import { EmptyStateRow } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { getServerCaller } from "@/lib/trpc-caller";
import { QuoteStatus } from "@prisma/client";

export const dynamic = "force-dynamic";

const STATUS_STYLE: Record<string, string> = {
  DRAFT: "bg-muted text-muted-foreground",
  SENT: "bg-blue-500/10 text-blue-700 dark:text-blue-300",
  VIEWED: "bg-violet-500/10 text-violet-700 dark:text-violet-300",
  ACCEPTED: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  REJECTED: "bg-destructive/10 text-destructive",
  EXPIRED: "bg-orange-500/10 text-orange-700 dark:text-orange-300",
};

export default async function QuotesPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}): Promise<React.ReactElement> {
  const sp = await searchParams;
  const status = (Object.values(QuoteStatus) as string[]).includes(sp.status ?? "")
    ? (sp.status as QuoteStatus)
    : undefined;

  const trpc = await getServerCaller();
  const quotes = await trpc.quotes.list({ status });

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Quotes</h1>
          <p className="text-sm text-muted-foreground">{quotes.length} total</p>
        </div>
        <Button asChild>
          <Link href="/quotes/new">New quote</Link>
        </Button>
      </div>

      <form className="flex items-center gap-2">
        <select
          name="status"
          defaultValue={sp.status ?? ""}
          className="h-9 rounded-md border border-input bg-transparent px-3 text-sm"
        >
          <option value="">Any status</option>
          {Object.values(QuoteStatus).map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <Button type="submit" variant="outline">
          Filter
        </Button>
      </form>

      <Card>
        <CardContent className="p-0">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">Number</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Contact</th>
                <th className="px-4 py-3 font-medium">Total</th>
                <th className="px-4 py-3 font-medium">Valid until</th>
                <th className="px-4 py-3 font-medium">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {quotes.length === 0 ? (
                <EmptyStateRow
                  colSpan={6}
                  title="No quotes yet"
                  body="Build a quote with line items, send it via a public share link, and we'll auto-create the invoice when it's accepted."
                  cta={{ label: "New quote", href: "/quotes/new" }}
                />
              ) : null}
              {quotes.map((q) => (
                <tr key={q.id} className="hover:bg-muted/30">
                  <td className="px-4 py-3 font-mono text-xs">
                    <Link href={`/quotes/${q.id}`} className="hover:underline">
                      {q.quoteNumber}
                    </Link>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[q.status] ?? ""}`}
                    >
                      {q.status}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    {q.contact ? (
                      <Link href={`/contacts/${q.contact.id}`} className="hover:underline">
                        {q.contact.name}
                        {q.contact.organization ? (
                          <span className="text-xs text-muted-foreground">
                            {" "}
                            · {q.contact.organization}
                          </span>
                        ) : null}
                      </Link>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs">
                    {q.currency} {String(q.total)}
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">
                    {q.validUntil?.toLocaleDateString() ?? "—"}
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">
                    {q.createdAt.toLocaleDateString()}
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
