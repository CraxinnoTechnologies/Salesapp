import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { InvoiceStatus, QuoteStatus } from "@prisma/client";

// Quotes and invoices linked to this project — the origin quote plus any
// change-request quotes. Approved quotes feed the Budget metric above;
// SENT/VIEWED ones are awaiting the client's decision.

type MoneyRow = {
  id: string;
  number: string;
  status: string;
  total: unknown;
  currency: string;
};

const QUOTE_BADGE: Partial<Record<QuoteStatus, string>> = {
  ACCEPTED: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  REJECTED: "bg-destructive/10 text-destructive",
  EXPIRED: "bg-muted text-muted-foreground line-through",
};
const INVOICE_BADGE: Partial<Record<InvoiceStatus, string>> = {
  PAID: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  OVERDUE: "bg-destructive/10 text-destructive",
  CANCELLED: "bg-muted text-muted-foreground line-through",
};

function quoteStatusLabel(status: string): string {
  if (status === QuoteStatus.SENT || status === QuoteStatus.VIEWED) return "PENDING APPROVAL";
  return status;
}

function Row({
  href,
  row,
  badgeClass,
  statusLabel,
}: {
  href: string;
  row: MoneyRow;
  badgeClass: string | undefined;
  statusLabel: string;
}): React.ReactElement {
  return (
    <li className="flex items-center justify-between gap-3 py-2">
      <div className="flex min-w-0 items-center gap-2">
        <Link href={href} className="font-mono text-xs font-medium hover:underline">
          {row.number}
        </Link>
        <span
          className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${badgeClass ?? "border text-muted-foreground"}`}
        >
          {statusLabel}
        </span>
      </div>
      <span className="font-mono text-xs tabular-nums">
        {row.currency} {String(row.total)}
      </span>
    </li>
  );
}

export function FinancialsCard({
  projectId,
  quotes,
  invoices,
}: {
  projectId: string;
  quotes: MoneyRow[];
  invoices: MoneyRow[];
}): React.ReactElement {
  return (
    <Card className="p-6">
      <div className="mb-4 flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">Financials</h2>
        <div className="flex gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href={`/quotes/new?projectId=${projectId}`}>New quote</Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href={`/invoices/new?projectId=${projectId}`}>New invoice</Link>
          </Button>
        </div>
      </div>

      <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        Quotes
      </h3>
      {quotes.length === 0 ? (
        <p className="py-2 text-sm text-muted-foreground">
          None yet — raise one for new scope the client hasn&rsquo;t approved.
        </p>
      ) : (
        <ul className="divide-y">
          {quotes.map((q) => (
            <Row
              key={q.id}
              href={`/quotes/${q.id}`}
              row={q}
              badgeClass={QUOTE_BADGE[q.status as QuoteStatus]}
              statusLabel={quoteStatusLabel(q.status)}
            />
          ))}
        </ul>
      )}

      <h3 className="mt-4 text-xs font-medium uppercase tracking-wide text-muted-foreground">
        Invoices
      </h3>
      {invoices.length === 0 ? (
        <p className="py-2 text-sm text-muted-foreground">None yet.</p>
      ) : (
        <ul className="divide-y">
          {invoices.map((inv) => (
            <Row
              key={inv.id}
              href={`/invoices/${inv.id}`}
              row={inv}
              badgeClass={INVOICE_BADGE[inv.status as InvoiceStatus]}
              statusLabel={inv.status}
            />
          ))}
        </ul>
      )}
    </Card>
  );
}
