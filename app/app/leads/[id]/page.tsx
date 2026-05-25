import Link from "next/link";
import { notFound } from "next/navigation";

import { ActivityTimeline } from "@/components/activity-timeline";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { getServerCaller } from "@/lib/trpc-caller";

import { LeadForm } from "../lead-form";
import { deleteLeadAction } from "../actions";

export const dynamic = "force-dynamic";

export default async function LeadDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<React.ReactElement> {
  const { id } = await params;
  const trpc = await getServerCaller();

  let lead: Awaited<ReturnType<typeof trpc.leads.get>>;
  try {
    lead = await trpc.leads.get({ id });
  } catch {
    notFound();
  }

  const [contacts, members, activity] = await Promise.all([
    trpc.contacts.list(),
    trpc.team.listMembers(),
    trpc.activity.listForEntity({ entityType: "Lead", entityId: id }),
  ]);

  return (
    <div className="flex flex-col gap-8">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {lead.contact ? lead.contact.name : "Unnamed lead"}
          </h1>
          <p className="text-sm text-muted-foreground">
            {lead.status}
            {lead.value ? ` · ${String(lead.value)}` : ""}
            {lead.assignedTo ? ` · assigned to ${lead.assignedTo.name}` : " · unassigned"}
          </p>
        </div>
        <form
          action={async () => {
            "use server";
            await deleteLeadAction(lead.id);
          }}
        >
          <Button type="submit" variant="destructive">
            Delete
          </Button>
        </form>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[2fr_1fr]">
        <section className="flex flex-col gap-3">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            Details
          </h2>
          <LeadForm
            initial={{
              id: lead.id,
              contactId: lead.contactId,
              source: lead.source,
              status: lead.status,
              value: lead.value ? String(lead.value) : null,
              assignedToId: lead.assignedToId,
              notes: lead.notes,
            }}
            contacts={contacts.map((c) => ({
              id: c.id,
              label: c.organization ? `${c.name} · ${c.organization}` : c.name,
            }))}
            assignees={members.map((m) => ({ id: m.id, label: m.name }))}
          />

          {lead.quotes.length > 0 ? (
            <>
              <h2 className="mt-4 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                Quotes ({lead.quotes.length})
              </h2>
              <Card>
                <CardContent className="p-0">
                  <table className="w-full text-sm">
                    <thead className="bg-muted/50 text-left text-xs uppercase text-muted-foreground">
                      <tr>
                        <th className="px-4 py-3 font-medium">Number</th>
                        <th className="px-4 py-3 font-medium">Status</th>
                        <th className="px-4 py-3 font-medium">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {lead.quotes.map((q) => (
                        <tr key={q.id}>
                          <td className="px-4 py-3">
                            <Link href={`/quotes/${q.id}`} className="font-mono text-xs hover:underline">
                              {q.quoteNumber}
                            </Link>
                          </td>
                          <td className="px-4 py-3 text-xs">{q.status}</td>
                          <td className="px-4 py-3 text-xs">
                            {q.currency} {String(q.total)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </CardContent>
              </Card>
            </>
          ) : null}
        </section>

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
