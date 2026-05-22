// Sales leaderboard: per-rep aggregates over a period.
//
// Metrics:
//   - leadsCreated  — Leads assigned to the rep, createdAt in range
//   - leadsWon      — Leads assigned to the rep, status = WON, closedAt in range
//   - revenue       — Sum of paid Invoices whose underlying Quote was authored
//                     by this rep, paidAt in range, per currency
//
// Notes:
//   - Revenue is keyed by currency. Mixing currencies is intentionally avoided.
//   - We list reps who have at least one of the above in the period.

import "server-only";

import { db } from "@/lib/db";
import { InvoiceStatus, LeadStatus } from "@prisma/client";

import { rangeFor, type Period, type Range } from "./periods";

export type LeaderboardRow = {
  userId: string;
  name: string;
  email: string;
  leadsCreated: number;
  leadsWon: number;
  revenueByCurrency: Record<string, number>;
};

export type LeaderboardResult = {
  period: Period;
  range: Range;
  rows: LeaderboardRow[];
};

export async function computeLeaderboard(
  period: Period,
  now: Date = new Date(),
): Promise<LeaderboardResult> {
  const range = rangeFor(period, now);

  // Run the three aggregates in parallel.
  const [leadsCreatedRows, leadsWonRows, revenueRows] = await Promise.all([
    db.lead.groupBy({
      by: ["assignedToId"],
      _count: { _all: true },
      where: {
        createdAt: { gte: range.from, lt: range.to },
        assignedToId: { not: null },
      },
    }),
    db.lead.groupBy({
      by: ["assignedToId"],
      _count: { _all: true },
      where: {
        status: LeadStatus.WON,
        closedAt: { gte: range.from, lt: range.to },
        assignedToId: { not: null },
      },
    }),
    // Revenue: join Invoice → Quote → author. We don't have a single groupBy
    // for that, so fetch the rows and bucket in JS.
    db.invoice.findMany({
      where: {
        status: InvoiceStatus.PAID,
        paidAt: { gte: range.from, lt: range.to },
        quoteId: { not: null },
      },
      select: {
        total: true,
        currency: true,
        quote: { select: { authorId: true } },
      },
    }),
  ]);

  // Stitch together. Collect the union of userIds first.
  const userIds = new Set<string>();
  for (const r of leadsCreatedRows) if (r.assignedToId) userIds.add(r.assignedToId);
  for (const r of leadsWonRows) if (r.assignedToId) userIds.add(r.assignedToId);
  for (const r of revenueRows) if (r.quote?.authorId) userIds.add(r.quote.authorId);

  if (userIds.size === 0) {
    return { period, range, rows: [] };
  }

  // Lookup user names in one query.
  const users = await db.$raw.user.findMany({
    where: { id: { in: [...userIds] } },
    select: { id: true, name: true, email: true },
  });
  const byId = new Map(users.map((u) => [u.id, u]));

  const leadsCreatedById = new Map<string, number>();
  for (const r of leadsCreatedRows) {
    if (r.assignedToId) leadsCreatedById.set(r.assignedToId, r._count._all);
  }
  const leadsWonById = new Map<string, number>();
  for (const r of leadsWonRows) {
    if (r.assignedToId) leadsWonById.set(r.assignedToId, r._count._all);
  }

  const revenueById = new Map<string, Record<string, number>>();
  for (const inv of revenueRows) {
    const uid = inv.quote?.authorId;
    if (!uid) continue;
    let perCurrency = revenueById.get(uid);
    if (!perCurrency) {
      perCurrency = {};
      revenueById.set(uid, perCurrency);
    }
    perCurrency[inv.currency] = (perCurrency[inv.currency] ?? 0) + Number(inv.total);
  }

  const rows: LeaderboardRow[] = [...userIds].map((uid) => {
    const user = byId.get(uid)!;
    return {
      userId: uid,
      name: user?.name ?? "Unknown",
      email: user?.email ?? "",
      leadsCreated: leadsCreatedById.get(uid) ?? 0,
      leadsWon: leadsWonById.get(uid) ?? 0,
      revenueByCurrency: revenueById.get(uid) ?? {},
    };
  });

  // Rank: primary by leadsWon desc, secondary by leadsCreated desc.
  rows.sort((a, b) => {
    if (b.leadsWon !== a.leadsWon) return b.leadsWon - a.leadsWon;
    return b.leadsCreated - a.leadsCreated;
  });

  return { period, range, rows };
}

/** Personal slice — the row for one user. Returns a zeroed row if no data. */
export async function computePersonalStats(
  userId: string,
  period: Period,
  now: Date = new Date(),
): Promise<LeaderboardRow> {
  const board = await computeLeaderboard(period, now);
  return (
    board.rows.find((r) => r.userId === userId) ?? {
      userId,
      name: "",
      email: "",
      leadsCreated: 0,
      leadsWon: 0,
      revenueByCurrency: {},
    }
  );
}
