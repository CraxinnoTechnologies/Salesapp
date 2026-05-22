// Delete `smoke-*` tenants and every row that hangs off them.
//
//   pnpm cleanup:smoke
//
// Idempotent. Safe to run on a populated DB — only touches companies whose
// subdomain starts with `smoke-`.

import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main(): Promise<void> {
  const companies = await prisma.company.findMany({
    where: { subdomain: { startsWith: "smoke-" } },
    select: { id: true, subdomain: true, name: true },
  });

  if (companies.length === 0) {
    console.error("No smoke tenants to clean up.");
    return;
  }

  console.error(`Cleaning up ${companies.length} smoke tenant(s):`);
  for (const c of companies) {
    console.error(`  - ${c.subdomain} (${c.name}, ${c.id})`);
  }

  const companyIds = companies.map((c) => c.id);

  // Order matters because of FK constraints. Some join tables cascade from
  // their parent; the rest we delete explicitly.

  // CredentialAccessLog → ProjectCredential (cascade) → handled by project delete
  // QuoteItem cascades from Quote; InvoiceItem cascades from Invoice.
  // ProjectMember / Milestone / ProjectCredential / CredentialAccessLog /
  // ProjectUpdate / ProjectFile / ProjectTask cascade from Project.

  await prisma.$transaction(async (tx) => {
    // Disconnect User.companyId from these companies so we can delete the
    // companies first. Users live on after — but for smoke we want them gone.
    await tx.activity.deleteMany({ where: { companyId: { in: companyIds } } });
    await tx.invoice.deleteMany({ where: { companyId: { in: companyIds } } });
    await tx.quote.deleteMany({ where: { companyId: { in: companyIds } } });
    await tx.project.deleteMany({ where: { companyId: { in: companyIds } } });
    await tx.lead.deleteMany({ where: { companyId: { in: companyIds } } });
    await tx.contact.deleteMany({ where: { companyId: { in: companyIds } } });
    await tx.invitation.deleteMany({ where: { companyId: { in: companyIds } } });
    await tx.subscription.deleteMany({ where: { companyId: { in: companyIds } } });
    await tx.companySequence.deleteMany({ where: { companyId: { in: companyIds } } });
    // Users in these tenants — remove their sessions + accounts first.
    const users = await tx.user.findMany({
      where: { companyId: { in: companyIds } },
      select: { id: true },
    });
    const userIds = users.map((u) => u.id);
    if (userIds.length > 0) {
      await tx.session.deleteMany({ where: { userId: { in: userIds } } });
      await tx.account.deleteMany({ where: { userId: { in: userIds } } });
      await tx.user.deleteMany({ where: { id: { in: userIds } } });
    }
    await tx.company.deleteMany({ where: { id: { in: companyIds } } });
  });

  console.error(`✓ Removed ${companies.length} tenant(s) and all associated rows.`);
}

main()
  .catch((err) => {
    console.error("cleanup failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
