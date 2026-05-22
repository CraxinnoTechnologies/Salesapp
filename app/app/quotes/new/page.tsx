import { notFound } from "next/navigation";

import { db } from "@/lib/db";
import { resolveTenantFromRequest } from "@/lib/tenant-resolve";
import { getServerCaller } from "@/lib/trpc-caller";

import { QuoteBuilder } from "../quote-builder";

export const dynamic = "force-dynamic";

export default async function NewQuotePage(): Promise<React.ReactElement> {
  const tenant = await resolveTenantFromRequest();
  if (!tenant) notFound();

  const trpc = await getServerCaller();
  const contacts = await trpc.contacts.list();

  const company = await db.$raw.company.findUnique({
    where: { id: tenant.companyId },
    select: { defaultCurrency: true },
  });

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold tracking-tight">New quote</h1>
      <QuoteBuilder
        contacts={contacts.map((c) => ({
          id: c.id,
          label: c.organization ? `${c.name} · ${c.organization}` : c.name,
        }))}
        defaultCurrency={company?.defaultCurrency ?? "USD"}
      />
    </div>
  );
}
