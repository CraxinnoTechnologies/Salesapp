// Tenant isolation integration test. Skipped automatically when DATABASE_URL
// is not set — the unit subdomain tests run unconditionally. To run this
// suite locally:
//
//   1. Provision a Supabase or local Postgres database
//   2. Set DATABASE_URL + DIRECT_URL in .env.test (or your shell)
//   3. pnpm prisma migrate deploy
//   4. pnpm test
//
// The suite creates two Companies, seeds rows in both, and asserts that:
//   - a tenant-scoped query under Company A's context never returns Company B's rows
//   - a tenant-scoped query with no context throws TenantContextError
//   - the admin context can read across tenants

import { afterAll, beforeAll, describe, expect, it } from "vitest";

const RUN = Boolean(process.env.DATABASE_URL);
const suite = RUN ? describe : describe.skip;

suite("Prisma tenant extension", () => {
  let db: typeof import("@/lib/db").db;
  let runWithTenantContext: typeof import("@/lib/db").runWithTenantContext;
  let acmeId: string;
  let globexId: string;

  beforeAll(async () => {
    const mod = await import("@/lib/db");
    db = mod.db;
    runWithTenantContext = mod.runWithTenantContext;

    const acme = await db.$raw.company.upsert({
      where: { subdomain: "isolation-acme" },
      update: {},
      create: { subdomain: "isolation-acme", name: "Isolation Acme" },
    });
    const globex = await db.$raw.company.upsert({
      where: { subdomain: "isolation-globex" },
      update: {},
      create: { subdomain: "isolation-globex", name: "Isolation Globex" },
    });
    acmeId = acme.id;
    globexId = globex.id;

    // Seed a contact in each company through the un-extended client.
    await db.$raw.contact.create({
      data: { companyId: acmeId, name: "Acme Contact" },
    });
    await db.$raw.contact.create({
      data: { companyId: globexId, name: "Globex Contact" },
    });
  });

  afterAll(async () => {
    if (!acmeId || !globexId) return;
    await db.$raw.contact.deleteMany({
      where: { companyId: { in: [acmeId, globexId] } },
    });
    await db.$raw.company.deleteMany({
      where: { id: { in: [acmeId, globexId] } },
    });
    await db.$raw.$disconnect();
  });

  it("only returns rows for the current tenant", async () => {
    const acmeContacts = await runWithTenantContext(
      { kind: "tenant", companyId: acmeId },
      () => db.contact.findMany({}),
    );
    expect(acmeContacts).toHaveLength(1);
    expect(acmeContacts[0]!.name).toBe("Acme Contact");

    const globexContacts = await runWithTenantContext(
      { kind: "tenant", companyId: globexId },
      () => db.contact.findMany({}),
    );
    expect(globexContacts).toHaveLength(1);
    expect(globexContacts[0]!.name).toBe("Globex Contact");
  });

  it("throws when a tenant-scoped query is attempted without context", async () => {
    await expect(db.contact.findMany({})).rejects.toThrow(/tenant context/i);
  });

  it("rejects attempts to override companyId via where clause", async () => {
    await expect(
      runWithTenantContext({ kind: "tenant", companyId: acmeId }, () =>
        db.contact.findMany({ where: { companyId: globexId } }),
      ),
    ).rejects.toThrow(/tenant context/i);
  });

  it("lets the admin context cross tenants", async () => {
    const all = await runWithTenantContext({ kind: "admin" }, () =>
      db.contact.findMany({
        where: { companyId: { in: [acmeId, globexId] } },
      }),
    );
    expect(all).toHaveLength(2);
  });
});
