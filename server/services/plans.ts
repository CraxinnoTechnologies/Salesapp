import "server-only";

import { Prisma, db } from "@/lib/db";
import { BillingPeriod } from "@prisma/client";

export type CreatePlanInput = {
  name: string;
  basePrice: string; // string-safe decimal
  includedSeats: number;
  extraSeatPrice: string;
  currency: string;
  billingPeriod: BillingPeriod;
  trialDays: number;
  features: Record<string, boolean>;
};

export async function listPlans() {
  return db.$raw.plan.findMany({
    orderBy: { createdAt: "asc" },
  });
}

export async function createPlan(input: CreatePlanInput) {
  return db.$raw.plan.create({
    data: {
      name: input.name.trim(),
      basePrice: new Prisma.Decimal(input.basePrice),
      includedSeats: input.includedSeats,
      extraSeatPrice: new Prisma.Decimal(input.extraSeatPrice),
      currency: input.currency.toUpperCase(),
      billingPeriod: input.billingPeriod,
      trialDays: input.trialDays,
      features: input.features,
    },
  });
}

export async function updatePlan(id: string, input: Partial<CreatePlanInput>) {
  const data: Prisma.PlanUpdateInput = {};
  if (input.name) data.name = input.name.trim();
  if (input.basePrice) data.basePrice = new Prisma.Decimal(input.basePrice);
  if (input.includedSeats !== undefined) data.includedSeats = input.includedSeats;
  if (input.extraSeatPrice) data.extraSeatPrice = new Prisma.Decimal(input.extraSeatPrice);
  if (input.currency) data.currency = input.currency.toUpperCase();
  if (input.billingPeriod) data.billingPeriod = input.billingPeriod;
  if (input.trialDays !== undefined) data.trialDays = input.trialDays;
  if (input.features) data.features = input.features;
  return db.$raw.plan.update({ where: { id }, data });
}

export async function togglePlanActive(id: string, isActive: boolean) {
  return db.$raw.plan.update({ where: { id }, data: { isActive } });
}
