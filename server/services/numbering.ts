// Per-tenant atomic sequence allocator. See sales-saas-spec.md §9.5.
//
// issueNumber('Q')   → "Q-0001", "Q-0002", ... per Company
// issueNumber('INV') → "INV-0001", ...
// issueNumber('CT')  → "CT-0001", ... (reserved for Phase 6 contracts)
//
// Concurrency: the increment uses a single UPDATE ... RETURNING inside a
// transaction. The unique (companyId, resource) constraint guarantees a single
// row per (tenant, resource) so two concurrent callers serialise on the row
// lock. No two callers can read the same value.

import "server-only";

import { db, getTenantContext } from "@/lib/db";

export type SequenceResource = "Q" | "INV" | "CT";

const PREFIX: Record<SequenceResource, string> = {
  Q: "Q-",
  INV: "INV-",
  CT: "CT-",
};

function tenantCompanyId(): string {
  const ctx = getTenantContext();
  if (ctx.kind !== "tenant") throw new Error("numbering service requires tenant context");
  return ctx.companyId;
}

export async function issueNumber(resource: SequenceResource): Promise<string> {
  const companyId = tenantCompanyId();
  const prefix = PREFIX[resource];

  // Use $raw because the tenant extension would re-inject companyId, which
  // collides with our explicit upsert on the unique key.
  const sequence = await db.$raw.$transaction(async (tx) => {
    // Ensure the row exists.
    await tx.companySequence.upsert({
      where: { companyId_resource: { companyId, resource } },
      create: { companyId, resource, prefix, nextValue: 1 },
      update: {},
    });

    // Atomic increment + read.
    return tx.companySequence.update({
      where: { companyId_resource: { companyId, resource } },
      data: { nextValue: { increment: 1 } },
      select: { nextValue: true, padding: true, prefix: true },
    });
  });

  // We just incremented to the next value; the issued number is the *previous*.
  const issuedValue = sequence.nextValue - 1;
  return `${sequence.prefix}${String(issuedValue).padStart(sequence.padding, "0")}`;
}

// Reset a tenant's sequence — admin-only, intended for fresh setup.
export async function resetSequence(resource: SequenceResource, nextValue = 1): Promise<void> {
  const companyId = tenantCompanyId();
  const prefix = PREFIX[resource];
  await db.$raw.companySequence.upsert({
    where: { companyId_resource: { companyId, resource } },
    create: { companyId, resource, prefix, nextValue },
    update: { nextValue },
  });
}
