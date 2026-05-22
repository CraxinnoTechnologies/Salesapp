import Link from "next/link";

import { Button } from "@/components/ui/button";
import { getServerCaller } from "@/lib/trpc-caller";

import { LeadsKanban, type KanbanLead } from "./kanban";

export const dynamic = "force-dynamic";

export default async function LeadsKanbanPage(): Promise<React.ReactElement> {
  const trpc = await getServerCaller();
  const leads = await trpc.leads.list();

  const cards: KanbanLead[] = leads.map((l) => ({
    id: l.id,
    status: l.status,
    value: l.value ? String(l.value) : null,
    contactName: l.contact?.name ?? null,
    contactOrg: l.contact?.organization ?? null,
    assignedToName: l.assignedTo?.name ?? null,
  }));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Pipeline</h1>
          <p className="text-sm text-muted-foreground">
            Drag a card between columns to update its status.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button asChild variant="outline">
            <Link href="/leads">Table view →</Link>
          </Button>
          <Button asChild>
            <Link href="/leads/new">New lead</Link>
          </Button>
        </div>
      </div>
      <LeadsKanban leads={cards} />
    </div>
  );
}
