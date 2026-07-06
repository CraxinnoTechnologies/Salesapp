import { PrismaClient, Role, SubscriptionStatus } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

const TRIAL_DAYS = 14;

async function main(): Promise<void> {
  const passwordHash = await bcrypt.hash("Password123!", 12);

  const launchPlan = await prisma.plan.upsert({
    where: { name: "Starter" },
    update: {},
    create: {
      name: "Starter",
      basePrice: "29",
      includedSeats: 5,
      extraSeatPrice: "3",
      currency: "USD",
      trialDays: 14,
      features: { leads: true, quotes: true, invoices: true, projects: true, clientPortal: true },
    },
  });

  const acme = await prisma.company.upsert({
    where: { subdomain: "acme" },
    update: {},
    create: {
      subdomain: "acme",
      name: "Acme Inc.",
      defaultCurrency: "USD",
      country: "US",
    },
  });

  const globex = await prisma.company.upsert({
    where: { subdomain: "globex" },
    update: {},
    create: {
      subdomain: "globex",
      name: "Globex Corp.",
      defaultCurrency: "USD",
      country: "US",
    },
  });

  // Without a Subscription row the tenant layout treats a workspace as
  // blocked, so seed both companies with a fresh trial.
  const now = new Date();
  const trialEndsAt = new Date(now.getTime() + TRIAL_DAYS * 24 * 60 * 60 * 1000);
  for (const company of [acme, globex]) {
    await prisma.subscription.upsert({
      where: { companyId: company.id },
      update: {},
      create: {
        companyId: company.id,
        planId: launchPlan.id,
        status: SubscriptionStatus.TRIALING,
        seatCount: launchPlan.includedSeats,
        currency: launchPlan.currency,
        trialEndsAt,
        currentPeriodStart: now,
        currentPeriodEnd: trialEndsAt,
      },
    });
  }

  await prisma.user.upsert({
    where: { email: "super@example.com" },
    update: {},
    create: {
      email: "super@example.com",
      name: "Platform Admin",
      passwordHash,
      roles: [Role.SUPER_ADMIN],
    },
  });

  await prisma.user.upsert({
    where: { email: "admin@acme.test" },
    update: {},
    create: {
      email: "admin@acme.test",
      name: "Acme Admin",
      passwordHash,
      roles: [Role.COMPANY_ADMIN],
      companyId: acme.id,
    },
  });

  await prisma.user.upsert({
    where: { email: "admin@globex.test" },
    update: {},
    create: {
      email: "admin@globex.test",
      name: "Globex Admin",
      passwordHash,
      roles: [Role.COMPANY_ADMIN],
      companyId: globex.id,
    },
  });

  console.error(
    `Seeded plan=${launchPlan.id} acme=${acme.id} globex=${globex.id}. Default password: Password123!`,
  );
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
