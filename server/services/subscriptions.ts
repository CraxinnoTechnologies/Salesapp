// Tenant-facing subscription management for /settings/billing.
//
// Activation is local-only for now: the Plan model carries no Stripe price
// ids and card collection (Stripe Elements) is Phase 1.5. When that lands,
// `activateSubscription` is the seam — collect the payment method first,
// call `createStripeSubscription` from lib/payments/stripe.ts, then persist
// the returned ids/periods instead of the locally computed ones. Webhooks
// keep the row in sync from then on.

import "server-only";

import { db, getTenantContext } from "@/lib/db";
import { BillingPeriod, SubscriptionStatus } from "@prisma/client";

export class SubscriptionServiceError extends Error {
  constructor(
    public code: "PLAN_NOT_FOUND" | "PLAN_INACTIVE",
    message: string,
  ) {
    super(message);
    this.name = "SubscriptionServiceError";
  }
}

function tenantCompanyId(): string {
  const ctx = getTenantContext();
  if (ctx.kind !== "tenant") {
    throw new Error("subscriptions service called without tenant context");
  }
  return ctx.companyId;
}

export async function getBillingOverview() {
  const companyId = tenantCompanyId();
  const [subscription, plans] = await Promise.all([
    db.$raw.subscription.findUnique({
      where: { companyId },
      select: {
        id: true,
        status: true,
        seatCount: true,
        currency: true,
        trialEndsAt: true,
        currentPeriodStart: true,
        currentPeriodEnd: true,
        cancelAt: true,
        plan: {
          select: {
            id: true,
            name: true,
            basePrice: true,
            includedSeats: true,
            extraSeatPrice: true,
            currency: true,
            billingPeriod: true,
          },
        },
      },
    }),
    db.$raw.plan.findMany({
      where: { isActive: true },
      orderBy: { basePrice: "asc" },
    }),
  ]);
  return { subscription, plans };
}

function nextPeriodEnd(from: Date, period: BillingPeriod): Date {
  const end = new Date(from);
  if (period === BillingPeriod.YEARLY) {
    end.setFullYear(end.getFullYear() + 1);
  } else {
    end.setMonth(end.getMonth() + 1);
  }
  return end;
}

/**
 * Put the tenant on the given plan and mark the subscription ACTIVE, starting
 * a fresh billing period now. Ends any trial — once on a paid plan the trial
 * state is irrelevant to gating.
 */
export async function activateSubscription(planId: string) {
  const companyId = tenantCompanyId();

  const plan = await db.$raw.plan.findUnique({ where: { id: planId } });
  if (!plan) {
    throw new SubscriptionServiceError("PLAN_NOT_FOUND", "That plan no longer exists");
  }
  if (!plan.isActive) {
    throw new SubscriptionServiceError("PLAN_INACTIVE", "That plan is not accepting sign-ups");
  }

  // Seats follow the actual member count so per-seat billing starts truthful.
  const memberCount = await db.$raw.user.count({ where: { companyId } });
  const seatCount = Math.max(1, memberCount);

  const now = new Date();
  const periodEnd = nextPeriodEnd(now, plan.billingPeriod);

  return db.$raw.subscription.upsert({
    where: { companyId },
    create: {
      companyId,
      planId: plan.id,
      status: SubscriptionStatus.ACTIVE,
      seatCount,
      currency: plan.currency,
      currentPeriodStart: now,
      currentPeriodEnd: periodEnd,
    },
    update: {
      planId: plan.id,
      status: SubscriptionStatus.ACTIVE,
      seatCount,
      currency: plan.currency,
      trialEndsAt: null,
      cancelAt: null,
      currentPeriodStart: now,
      currentPeriodEnd: periodEnd,
    },
  });
}
