import Link from "next/link";

import { EmptyStateRow } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { getServerCaller } from "@/lib/trpc-caller";
import { LeadStatus } from "@prisma/client";

export const dynamic = "force-dynamic";

type SearchParams = Promise<{ status?: string; assignedToId?: string; view?: string }>;

export default async function LeadsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}): Promise<React.ReactElement> {
  const params = await searchParams;
  const status = (Object.values(LeadStatus) as string[]).includes(params.status ?? "")
    ? (params.status as LeadStatus)
    : undefined;

  const trpc = await getServerCaller();
  const [leads, members] = await Promise.all([
    trpc.leads.list({ status, assignedToId: params.assignedToId }),
    trpc.team.listMembers(),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Leads</h1>
          <p className="text-sm text-muted-foreground">
            Your sales pipeline. {leads.length} total
            {status ? ` · filtered to ${status}` : ""}.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button asChild variant="outline">
            <Link href="/leads/kanban">Kanban view →</Link>
          </Button>
          <Button asChild>
            <Link href="/leads/new">New lead</Link>
          </Button>
        </div>
      </div>

      <form className="flex items-center gap-2">
        <select
          name="status"
          defaultValue={params.status ?? ""}
          className="h-9 rounded-md border border-input bg-transparent px-3 text-sm"
        >
          <option value="">Any status</option>
          {Object.values(LeadStatus).map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <select
          name="assignedToId"
          defaultValue={params.assignedToId ?? ""}
          className="h-9 rounded-md border border-input bg-transparent px-3 text-sm"
        >
          <option value="">Any rep</option>
          {members.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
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
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Contact</th>
                <th className="px-4 py-3 font-medium">Value</th>
                <th className="px-4 py-3 font-medium">Assigned</th>
                <th className="px-4 py-3 font-medium">Updated</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {leads.length === 0 ? (
                <EmptyStateRow
                  colSpan={5}
                  title="No leads yet"
                  body="Track every prospect in one place. Start by adding the first lead — drag it across the kanban as it progresses."
                  cta={{ label: "Add a lead", href: "/leads/new" }}
                />
              ) : null}
              {leads.map((l) => (
                <tr key={l.id} className="hover:bg-muted/30">
                  <td className="px-4 py-3">
                    <Link href={`/leads/${l.id}`} className="hover:underline">
                      <span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-medium">
                        {l.status}
                      </span>
                    </Link>
                  </td>
                  <td className="px-4 py-3">
                    {l.contact ? (
                      <Link href={`/contacts/${l.contact.id}`} className="hover:underline">
                        {l.contact.name}
                        {l.contact.organization ? (
                          <span className="text-xs text-muted-foreground">
                            {" "}
                            · {l.contact.organization}
                          </span>
                        ) : null}
                      </Link>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs">{l.value ? String(l.value) : "—"}</td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">
                    {l.assignedTo?.name ?? "—"}
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">
                    {l.updatedAt.toLocaleDateString()}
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
