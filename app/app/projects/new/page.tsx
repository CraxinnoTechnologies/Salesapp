import { getServerCaller } from "@/lib/trpc-caller";

import { ProjectForm } from "../project-form";

export const dynamic = "force-dynamic";

export default async function NewProjectPage({
  searchParams,
}: {
  searchParams: Promise<{ quoteId?: string }>;
}): Promise<React.ReactElement> {
  const [sp, trpc] = await Promise.all([searchParams, getServerCaller()]);
  const contacts = await trpc.contacts.list();

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold tracking-tight">New project</h1>
      {sp.quoteId ? (
        <p className="text-xs text-muted-foreground">
          Linking to quote{" "}
          <code className="rounded bg-muted px-1.5 py-0.5 font-mono">{sp.quoteId}</code>
        </p>
      ) : null}
      <ProjectForm
        contacts={contacts.map((c) => ({
          id: c.id,
          label: c.organization ? `${c.name} · ${c.organization}` : c.name,
        }))}
        fixedQuoteId={sp.quoteId}
      />
    </div>
  );
}
