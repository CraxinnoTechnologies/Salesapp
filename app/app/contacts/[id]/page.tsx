import Link from "next/link";
import { notFound } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getServerCaller } from "@/lib/trpc-caller";

import { ContactForm } from "../contact-form";
import { deleteContactAction } from "../actions";

export const dynamic = "force-dynamic";

export default async function ContactDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<React.ReactElement> {
  const { id } = await params;
  const trpc = await getServerCaller();

  let contact: Awaited<ReturnType<typeof trpc.contacts.get>>;
  try {
    contact = await trpc.contacts.get({ id });
  } catch {
    notFound();
  }

  return (
    <div className="flex flex-col gap-8">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{contact.name}</h1>
          <p className="text-sm text-muted-foreground">
            {contact.organization ?? "—"}
            {contact.email ? ` · ${contact.email}` : ""}
          </p>
        </div>
        <form
          action={async () => {
            "use server";
            await deleteContactAction(contact.id);
          }}
        >
          <Button type="submit" variant="destructive">
            Delete
          </Button>
        </form>
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          Details
        </h2>
        <ContactForm
          initial={{
            id: contact.id,
            name: contact.name,
            email: contact.email,
            phone: contact.phone,
            organization: contact.organization,
            notes: contact.notes,
          }}
        />
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          Associated with this contact
        </h2>
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          <AssociationCard
            title={`Projects (${contact.projects.length})`}
            empty="No projects yet."
            emptyAction={{ href: `/projects/new`, label: "Start a project" }}
            rows={contact.projects.map((p) => ({
              key: p.id,
              href: `/projects/${p.id}`,
              primary: p.name,
              badge: p.status,
              badgeClass: BADGE[p.status],
              meta: p.deliveryDate ? `due ${p.deliveryDate.toLocaleDateString()}` : undefined,
            }))}
          />
          <AssociationCard
            title={`Leads (${contact.leads.length})`}
            empty="No leads linked."
            emptyAction={{ href: `/leads/new`, label: "Create a lead" }}
            rows={contact.leads.map((l) => ({
              key: l.id,
              href: `/leads/${l.id}`,
              primary: l.value ? `Lead · ${String(l.value)}` : "Lead",
              badge: l.status,
              badgeClass: BADGE[l.status],
              meta: l.createdAt.toLocaleDateString(),
            }))}
          />
          <AssociationCard
            title={`Quotes (${contact.quotes.length})`}
            empty="No quotes yet."
            emptyAction={{ href: `/quotes/new`, label: "New quote" }}
            rows={contact.quotes.map((q) => ({
              key: q.id,
              href: `/quotes/${q.id}`,
              primary: q.quoteNumber,
              mono: true,
              badge: q.status,
              badgeClass: BADGE[q.status],
              meta: `${q.currency} ${String(q.total)}`,
            }))}
          />
          <AssociationCard
            title={`Invoices (${contact.invoices.length})`}
            empty="No invoices yet."
            emptyAction={{ href: `/invoices/new`, label: "New invoice" }}
            rows={contact.invoices.map((inv) => ({
              key: inv.id,
              href: `/invoices/${inv.id}`,
              primary: inv.invoiceNumber,
              mono: true,
              badge: inv.status,
              badgeClass: BADGE[inv.status],
              meta: `${inv.currency} ${String(inv.total)} · due ${inv.dueDate.toLocaleDateString()}`,
            }))}
          />
        </div>
      </section>
    </div>
  );
}

// Shared status-badge tones across the four association lists. Anything not
// listed falls back to a neutral outline.
const BADGE: Record<string, string> = {
  // success-ish
  PAID: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  ACCEPTED: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  WON: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  COMPLETED: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  ACTIVE: "bg-blue-500/10 text-blue-700 dark:text-blue-300",
  // attention
  OVERDUE: "bg-destructive/10 text-destructive",
  REJECTED: "bg-destructive/10 text-destructive",
  LOST: "bg-destructive/10 text-destructive",
  BLOCKED: "bg-destructive/10 text-destructive",
  CANCELLED: "bg-muted text-muted-foreground line-through",
  EXPIRED: "bg-muted text-muted-foreground line-through",
};

type AssociationRow = {
  key: string;
  href: string;
  primary: string;
  mono?: boolean;
  badge: string;
  badgeClass?: string;
  meta?: string;
};

function AssociationCard({
  title,
  empty,
  emptyAction,
  rows,
}: {
  title: string;
  empty: string;
  emptyAction: { href: string; label: string };
  rows: AssociationRow[];
}): React.ReactElement {
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        {rows.length === 0 ? (
          <p className="px-6 pb-5 text-sm text-muted-foreground">
            {empty}{" "}
            <Link href={emptyAction.href} className="underline-offset-4 hover:underline">
              {emptyAction.label}
            </Link>
          </p>
        ) : (
          <ul className="divide-y">
            {rows.map((row) => (
              <li key={row.key}>
                <Link
                  href={row.href}
                  className="flex items-center justify-between gap-3 px-6 py-3 transition-colors hover:bg-muted/30"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span
                      className={`truncate text-sm font-medium ${row.mono ? "font-mono text-xs" : ""}`}
                    >
                      {row.primary}
                    </span>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ${row.badgeClass ?? "border text-muted-foreground"}`}
                    >
                      {row.badge}
                    </span>
                  </span>
                  {row.meta ? (
                    <span className="shrink-0 text-xs text-muted-foreground">{row.meta}</span>
                  ) : null}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
