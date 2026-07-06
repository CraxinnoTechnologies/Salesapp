import { notFound } from "next/navigation";

import { db } from "@/lib/db";
import { resolveTenantFromRequest } from "@/lib/tenant-resolve";
import { getServerCaller } from "@/lib/trpc-caller";

import { QuoteBuilder } from "../quote-builder";

export const dynamic = "force-dynamic";

export default async function NewQuotePage({
  searchParams,
}: {
  searchParams: Promise<{ projectId?: string }>;
}): Promise<React.ReactElement> {
  const [tenant, trpc, sp] = await Promise.all([
    resolveTenantFromRequest(),
    getServerCaller(),
    searchParams,
  ]);
  if (!tenant) notFound();

  const [contacts, projects, company] = await Promise.all([
    trpc.contacts.list(),
    trpc.projects.list(),
    db.$raw.company.findUnique({
      where: { id: tenant.companyId },
      select: { defaultCurrency: true },
    }),
  ]);

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold tracking-tight">New quote</h1>
      <QuoteBuilder
        contacts={contacts.map((c) => ({
          id: c.id,
          label: c.organization ? `${c.name} · ${c.organization}` : c.name,
        }))}
        projects={projects.map((p) => ({ id: p.id, label: p.name }))}
        defaultProjectId={sp.projectId ?? null}
        defaultCurrency={company?.defaultCurrency ?? "USD"}
      />
    </div>
  );
}
