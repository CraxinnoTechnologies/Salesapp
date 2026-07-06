import { notFound } from "next/navigation";

import { db } from "@/lib/db";
import { resolveTenantFromRequest } from "@/lib/tenant-resolve";
import { getServerCaller } from "@/lib/trpc-caller";

import { InvoiceBuilder } from "../invoice-builder";

export const dynamic = "force-dynamic";

export default async function NewInvoicePage({
  searchParams,
}: {
  searchParams: Promise<{ projectId?: string; milestoneId?: string }>;
}): Promise<React.ReactElement> {
  const [tenant, trpc, sp] = await Promise.all([
    resolveTenantFromRequest(),
    getServerCaller(),
    searchParams,
  ]);
  if (!tenant) notFound();

  const [contacts, projects, milestones, company] = await Promise.all([
    trpc.contacts.list(),
    trpc.projects.list(),
    // Milestones that can still be billed — each carries at most one invoice.
    db.$raw.milestone.findMany({
      where: { project: { companyId: tenant.companyId }, invoice: null },
      orderBy: { order: "asc" },
      select: { id: true, title: true, projectId: true },
    }),
    db.$raw.company.findUnique({
      where: { id: tenant.companyId },
      select: { defaultCurrency: true },
    }),
  ]);

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">New invoice</h1>
        <p className="text-sm text-muted-foreground">
          Issue an invoice directly — no quote required.
        </p>
      </div>
      <InvoiceBuilder
        contacts={contacts.map((c) => ({
          id: c.id,
          label: c.organization ? `${c.name} · ${c.organization}` : c.name,
        }))}
        projects={projects.map((p) => ({ id: p.id, label: p.name }))}
        milestones={milestones.map((m) => ({ id: m.id, label: m.title, projectId: m.projectId }))}
        defaultProjectId={sp.projectId ?? null}
        defaultMilestoneId={sp.milestoneId ?? null}
        defaultCurrency={company?.defaultCurrency ?? "USD"}
      />
    </div>
  );
}
