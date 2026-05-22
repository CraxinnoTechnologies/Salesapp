import { getServerCaller } from "@/lib/trpc-caller";

import { LeadForm } from "../lead-form";

export const dynamic = "force-dynamic";

export default async function NewLeadPage(): Promise<React.ReactElement> {
  const trpc = await getServerCaller();
  const [contacts, members] = await Promise.all([
    trpc.contacts.list(),
    trpc.team.listMembers(),
  ]);

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold tracking-tight">New lead</h1>
      <LeadForm
        contacts={contacts.map((c) => ({
          id: c.id,
          label: c.organization ? `${c.name} · ${c.organization}` : c.name,
        }))}
        assignees={members.map((m) => ({ id: m.id, label: m.name }))}
      />
    </div>
  );
}
