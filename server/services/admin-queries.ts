// SuperAdmin read queries that legitimately cross tenants. All use db.$raw —
// the tenant extension would block these otherwise.

import "server-only";

import { db } from "@/lib/db";
import { CompanyStatus, Role, SubscriptionStatus } from "@prisma/client";

export async function listCompanies(filter?: { status?: CompanyStatus; search?: string }) {
  return db.$raw.company.findMany({
    where: {
      status: filter?.status,
      OR: filter?.search
        ? [
            { name: { contains: filter.search, mode: "insensitive" } },
            { subdomain: { contains: filter.search.toLowerCase() } },
          ]
        : undefined,
    },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      subdomain: true,
      name: true,
      status: true,
      country: true,
      createdAt: true,
      _count: { select: { users: true } },
      subscription: {
        select: { status: true, trialEndsAt: true, plan: { select: { name: true } } },
      },
    },
  });
}

export async function getCompanyDetail(id: string) {
  return db.$raw.company.findUnique({
    where: { id },
    select: {
      id: true,
      subdomain: true,
      name: true,
      status: true,
      country: true,
      gstin: true,
      defaultCurrency: true,
      stripeCustomerId: true,
      razorpayCustomerId: true,
      createdAt: true,
      _count: {
        select: {
          leads: true,
          contacts: true,
          quotes: true,
          invoices: true,
          projects: true,
        },
      },
      users: {
        select: { id: true, email: true, name: true, roles: true, createdAt: true },
        orderBy: { createdAt: "asc" },
      },
      subscription: {
        select: {
          id: true,
          status: true,
          seatCount: true,
          currency: true,
          trialEndsAt: true,
          currentPeriodStart: true,
          currentPeriodEnd: true,
          cancelAt: true,
          stripeSubscriptionId: true,
          razorpaySubscriptionId: true,
          plan: {
            select: {
              id: true,
              name: true,
              basePrice: true,
              extraSeatPrice: true,
              includedSeats: true,
              currency: true,
              billingPeriod: true,
            },
          },
        },
      },
    },
  });
}

export async function listSubscriptions() {
  return db.$raw.subscription.findMany({
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      status: true,
      seatCount: true,
      currency: true,
      trialEndsAt: true,
      currentPeriodEnd: true,
      company: { select: { id: true, subdomain: true, name: true } },
      plan: { select: { name: true, basePrice: true, extraSeatPrice: true } },
    },
  });
}

export async function adminDashboardCounts() {
  const [activeCompanies, trialingSubs, pastDueSubs, allActiveSubs] = await Promise.all([
    db.$raw.company.count({ where: { status: CompanyStatus.ACTIVE } }),
    db.$raw.subscription.count({ where: { status: SubscriptionStatus.TRIALING } }),
    db.$raw.subscription.count({ where: { status: SubscriptionStatus.PAST_DUE } }),
    db.$raw.subscription.findMany({
      where: { status: SubscriptionStatus.ACTIVE },
      select: {
        seatCount: true,
        currency: true,
        plan: { select: { basePrice: true, includedSeats: true, extraSeatPrice: true } },
      },
    }),
  ]);

  // Naïve MRR estimate in plan currency. Multi-currency aggregation belongs
  // in Phase 5 analytics, not the admin dashboard.
  const mrrByCurrency = new Map<string, number>();
  for (const sub of allActiveSubs) {
    const base = Number(sub.plan.basePrice);
    const extraSeats = Math.max(0, sub.seatCount - sub.plan.includedSeats);
    const extra = extraSeats * Number(sub.plan.extraSeatPrice);
    mrrByCurrency.set(sub.currency, (mrrByCurrency.get(sub.currency) ?? 0) + base + extra);
  }

  return {
    activeCompanies,
    trialingSubs,
    pastDueSubs,
    mrr: Object.fromEntries(mrrByCurrency),
  };
}

export async function listSuperAdmins() {
  return db.$raw.user.findMany({
    where: { roles: { has: Role.SUPER_ADMIN } },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      name: true,
      email: true,
      twoFactorEnabled: true,
      createdAt: true,
    },
  });
}
