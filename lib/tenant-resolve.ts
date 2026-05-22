import "server-only";

import { unstable_cache } from "next/cache";
import { headers } from "next/headers";

import { db } from "@/lib/db";
import type { CompanyStatus, SubscriptionStatus } from "@prisma/client";

export type ResolvedTenant = {
  companyId: string;
  subdomain: string;
  name: string;
  status: CompanyStatus;
  subscription: {
    status: SubscriptionStatus;
    trialEndsAt: Date | null;
    currentPeriodEnd: Date | null;
  } | null;
};

// Cache the subdomain → company row. The (app) layout reads this on every
// authenticated navigation; without the cache it's a Postgres round-trip
// per click. 60s revalidate keeps subscription/status changes near-live;
// mutation sites (company status, Stripe webhooks) call revalidateTag
// for instant invalidation.
//
// The `db.$raw` access is deliberate: this query crosses tenants by design
// (the request hasn't been bound to a tenant yet — that's what this *does*).
const COMPANY_CACHE_TAG = "company-by-subdomain";

// Exported so server/trpc.ts (companyProcedure) can share the same cache — every
// tRPC call needs the company-by-subdomain lookup for tenant scoping, and we
// don't want to make a fresh Postgres round-trip for it on every dashboard
// click. Marked with `export` here (not above the unstable_cache call directly)
// so the wrapped function is captured before being re-exported.
export const getCachedCompanyBySubdomain = unstable_cache(
  async (subdomain: string): Promise<ResolvedTenant | null> => {
    const company = await db.$raw.company.findUnique({
      where: { subdomain },
      select: {
        id: true,
        subdomain: true,
        name: true,
        status: true,
        subscription: {
          select: { status: true, trialEndsAt: true, currentPeriodEnd: true },
        },
      },
    });
    if (!company) return null;
    return {
      companyId: company.id,
      subdomain: company.subdomain,
      name: company.name,
      status: company.status,
      subscription: company.subscription,
    };
  },
  [COMPANY_CACHE_TAG],
  { revalidate: 60, tags: [COMPANY_CACHE_TAG] },
);

// Reads the resolved subdomain forwarded by middleware (`x-tenant-subdomain`)
// and loads the Company. Returns null when there is no tenant context
// (marketing / admin surfaces).
export async function resolveTenantFromRequest(): Promise<ResolvedTenant | null> {
  const h = await headers();
  const subdomain = h.get("x-tenant-subdomain");
  if (!subdomain) return null;
  return getCachedCompanyBySubdomain(subdomain);
}

// Re-exported so mutation paths can invalidate without importing next/cache directly.
export const TENANT_CACHE_TAG = COMPANY_CACHE_TAG;
