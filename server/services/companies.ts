// Companies service — provisioning, suspension, lookup.
//
// `provisionCompany` is the signup primitive: creates a Company + first
// CompanyAdmin User + a TRIALING Subscription, atomically. Stripe customer
// creation is wired up when STRIPE_SECRET_KEY is present; otherwise the
// Company is created without a Stripe customer and we backfill later.

import "server-only";

import bcrypt from "bcryptjs";
import { revalidateTag } from "next/cache";

import { db } from "@/lib/db";
import { isValidTenantSubdomain } from "@/lib/tenant";
import { TENANT_CACHE_TAG } from "@/lib/tenant-resolve";
import { CompanyStatus, Role, SubscriptionStatus } from "@prisma/client";

const TRIAL_DAYS = 14;

export class CompanyServiceError extends Error {
  constructor(
    public code:
      | "SUBDOMAIN_TAKEN"
      | "SUBDOMAIN_INVALID"
      | "EMAIL_TAKEN"
      | "NO_LAUNCH_PLAN"
      | "INTERNAL",
    message: string,
  ) {
    super(message);
    this.name = "CompanyServiceError";
  }
}

export type ProvisionCompanyInput = {
  companyName: string;
  subdomain: string;
  adminName: string;
  adminEmail: string;
  adminPassword: string;
  country?: string;
};

export type ProvisionCompanyResult = {
  companyId: string;
  subdomain: string;
  userId: string;
};

/**
 * Create Company + first CompanyAdmin + TRIALING Subscription in a single
 * transaction. Idempotent on (subdomain, email): re-running with the same
 * input throws `SUBDOMAIN_TAKEN` or `EMAIL_TAKEN`.
 */
export async function provisionCompany(
  input: ProvisionCompanyInput,
): Promise<ProvisionCompanyResult> {
  const subdomain = input.subdomain.trim().toLowerCase();
  if (!isValidTenantSubdomain(subdomain)) {
    throw new CompanyServiceError(
      "SUBDOMAIN_INVALID",
      "Subdomain must be lowercase alphanumeric (hyphens allowed, not leading/trailing) and not a reserved word",
    );
  }

  const emailLower = input.adminEmail.trim().toLowerCase();

  // Three independent validations plus the (CPU-bound) password hash — run
  // together; the hash is wasted work only on the failure path.
  const [existingSubdomain, existingUser, launchPlan, passwordHash] = await Promise.all([
    db.$raw.company.findUnique({ where: { subdomain }, select: { id: true } }),
    db.$raw.user.findUnique({ where: { email: emailLower }, select: { id: true } }),
    db.$raw.plan.findFirst({ where: { isActive: true }, orderBy: { createdAt: "asc" } }),
    bcrypt.hash(input.adminPassword, 12),
  ]);
  if (existingSubdomain) {
    throw new CompanyServiceError("SUBDOMAIN_TAKEN", "That workspace name is taken");
  }
  if (existingUser) {
    throw new CompanyServiceError("EMAIL_TAKEN", "An account with that email already exists");
  }
  if (!launchPlan) {
    throw new CompanyServiceError(
      "NO_LAUNCH_PLAN",
      "No active plan configured — SuperAdmin must create one before signups",
    );
  }

  const now = new Date();
  const trialEndsAt = new Date(now.getTime() + TRIAL_DAYS * 24 * 60 * 60 * 1000);

  const result = await db.$raw.$transaction(async (tx) => {
    const company = await tx.company.create({
      data: {
        subdomain,
        name: input.companyName.trim(),
        status: CompanyStatus.ACTIVE,
        defaultCurrency: launchPlan.currency,
        country: input.country?.trim() || null,
      },
    });

    const user = await tx.user.create({
      data: {
        email: emailLower,
        name: input.adminName.trim(),
        passwordHash,
        roles: [Role.COMPANY_ADMIN],
        companyId: company.id,
      },
    });

    await tx.subscription.create({
      data: {
        companyId: company.id,
        planId: launchPlan.id,
        status: SubscriptionStatus.TRIALING,
        seatCount: 1,
        currency: launchPlan.currency,
        trialEndsAt,
        currentPeriodStart: now,
        currentPeriodEnd: trialEndsAt,
      },
    });

    return { companyId: company.id, subdomain: company.subdomain, userId: user.id };
  });

  // Stripe customer creation — best-effort. If STRIPE_SECRET_KEY is missing or
  // the call fails, we log and move on; the customer can be backfilled later.
  try {
    const { createStripeCustomer } = await import("@/lib/payments/stripe");
    const stripeId = await createStripeCustomer({
      companyId: result.companyId,
      companyName: input.companyName,
      adminEmail: emailLower,
    });
    if (stripeId) {
      await db.$raw.company.update({
        where: { id: result.companyId },
        data: { stripeCustomerId: stripeId },
      });
    }
  } catch (err) {
    console.error("Stripe customer create failed (continuing without):", err);
  }

  return result;
}

export async function suspendCompany(companyId: string): Promise<void> {
  await db.$raw.$transaction([
    db.$raw.company.update({
      where: { id: companyId },
      data: { status: CompanyStatus.SUSPENDED },
    }),
  ]);
  // Bust the cached subdomain → company entry so suspension takes effect on
  // the very next request instead of waiting up to 60s for the TTL.
  revalidateTag(TENANT_CACHE_TAG);
}

export async function unsuspendCompany(companyId: string): Promise<void> {
  await db.$raw.company.update({
    where: { id: companyId },
    data: { status: CompanyStatus.ACTIVE },
  });
  revalidateTag(TENANT_CACHE_TAG);
}
