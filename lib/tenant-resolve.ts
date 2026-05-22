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

// `unstable_cache` JSON-serializes the cached payload, which converts Date
// objects to ISO strings on the way out. To keep the consumer-facing type
// honest (Date instances, not strings) and to avoid the trap where downstream
// code calls .getTime() on a hydrated-from-string value, the inner cache
// stores numeric millisecond timestamps and the public wrapper rehydrates them
// to Date instances at the boundary.
type CachedTenant = {
  companyId: string;
  subdomain: string;
  name: string;
  status: CompanyStatus;
  subscription: {
    status: SubscriptionStatus;
    trialEndsAtMs: number | null;
    currentPeriodEndMs: number | null;
  } | null;
};

const COMPANY_CACHE_TAG = "company-by-subdomain";
// Bumped from v1 → v2 when the cached payload schema changed from raw Prisma
// Dates (which JSON-serialize to strings on the way out, causing
// `.getTime is not a function` at consumers) to numeric ms timestamps that
// the read-side hydrates back to Date. Bump again on any future shape change.
const COMPANY_CACHE_VERSION = "v2";

const getCachedCompanyBySubdomainInner = unstable_cache(
  async (subdomain: string): Promise<CachedTenant | null> => {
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
      subscription: company.subscription
        ? {
            status: company.subscription.status,
            trialEndsAtMs: company.subscription.trialEndsAt?.getTime() ?? null,
            currentPeriodEndMs: company.subscription.currentPeriodEnd?.getTime() ?? null,
          }
        : null,
    };
  },
  [COMPANY_CACHE_TAG, COMPANY_CACHE_VERSION],
  { revalidate: 60, tags: [COMPANY_CACHE_TAG] },
);

// Shared between the (app) layout (resolveTenantFromRequest) and server/trpc.ts
// (companyProcedure). Hydrates serialized timestamps back to Date so the
// consumer-facing shape matches Prisma's return shape.
export async function getCachedCompanyBySubdomain(
  subdomain: string,
): Promise<ResolvedTenant | null> {
  const c = await getCachedCompanyBySubdomainInner(subdomain);
  if (!c) return null;
  return {
    companyId: c.companyId,
    subdomain: c.subdomain,
    name: c.name,
    status: c.status,
    subscription: c.subscription
      ? {
          status: c.subscription.status,
          trialEndsAt:
            c.subscription.trialEndsAtMs !== null
              ? new Date(c.subscription.trialEndsAtMs)
              : null,
          currentPeriodEnd:
            c.subscription.currentPeriodEndMs !== null
              ? new Date(c.subscription.currentPeriodEndMs)
              : null,
        }
      : null,
  };
}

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
