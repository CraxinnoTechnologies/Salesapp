import "server-only";

import { headers } from "next/headers";

import { db } from "@/lib/db";

// Reads the resolved subdomain forwarded by middleware (`x-tenant-subdomain`)
// and loads the Company. Returns null when there is no tenant context
// (marketing / admin surfaces).
export async function resolveTenantFromRequest(): Promise<{
  companyId: string;
  subdomain: string;
  name: string;
} | null> {
  const h = await headers();
  const subdomain = h.get("x-tenant-subdomain");
  if (!subdomain) return null;

  const company = await db.$raw.company.findUnique({
    where: { subdomain },
    select: { id: true, subdomain: true, name: true },
  });
  if (!company) return null;

  return { companyId: company.id, subdomain: company.subdomain, name: company.name };
}
