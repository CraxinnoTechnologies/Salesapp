// Revenue trends. Realised (paid) and pipeline (sent + viewed) breakdowns per
// currency. Multi-currency-safe: we don't convert — each currency is its own
// series. The UI is responsible for showing all currencies the tenant uses.
//
// "Realised" = Invoice.status = PAID AND paidAt within range.
// "Pipeline" = Invoice.status in (SENT, VIEWED, PARTIAL, OVERDUE) AND issuedAt within range.

import "server-only";

import { db } from "@/lib/db";
import { InvoiceStatus } from "@prisma/client";

import {
  monthKey,
  monthsBetween,
  percentChange,
  rangeFor,
  round1,
  type Period,
  type Range,
} from "./periods";

export type RevenueMonth = {
  /** "YYYY-MM" */
  month: string;
  realised: number;
  pipeline: number;
};

export type RevenueSeries = {
  currency: string;
  /** Ordered chronologically, last 12 months by default. */
  months: RevenueMonth[];
  totals: {
    realised: number;
    pipeline: number;
  };
};

export type RevenueComparisons = {
  mom: number; // % change vs previous month
  qoq: number; // % change vs previous quarter
  yoy: number; // % change vs previous year
};

export type RevenueResult = {
  series: RevenueSeries[];
  comparisons: Record<string, RevenueComparisons>; // keyed by currency
};

/** Last `months` calendar months (inclusive of current). */
function trailingRange(months: number, now: Date): Range {
  const to = new Date(now);
  const from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (months - 1), 1));
  return { from, to };
}

export async function computeRevenue(
  opts: {
    /** Number of trailing months to chart (default 12). */
    months?: number;
    /** Override "now" for deterministic tests. */
    now?: Date;
  } = {},
): Promise<RevenueResult> {
  const now = opts.now ?? new Date();
  const months = opts.months ?? 12;
  const range = trailingRange(months, now);

  // Pull all relevant invoices once. With at most thousands per tenant we're
  // fine doing the bucketing in JS.
  const paid = await db.invoice.findMany({
    where: {
      status: InvoiceStatus.PAID,
      paidAt: { gte: range.from, lte: now },
    },
    select: { paidAt: true, total: true, currency: true },
  });
  const pipeline = await db.invoice.findMany({
    where: {
      status: { in: [InvoiceStatus.SENT, InvoiceStatus.VIEWED, InvoiceStatus.PARTIAL, InvoiceStatus.OVERDUE] },
      issuedAt: { gte: range.from, lte: now },
    },
    select: { issuedAt: true, total: true, currency: true },
  });

  // Bucket: currency → month → {realised, pipeline}
  type Bucket = { realised: number; pipeline: number };
  const buckets = new Map<string, Map<string, Bucket>>();

  function bucket(currency: string, month: string): Bucket {
    let perCurrency = buckets.get(currency);
    if (!perCurrency) {
      perCurrency = new Map();
      buckets.set(currency, perCurrency);
    }
    let b = perCurrency.get(month);
    if (!b) {
      b = { realised: 0, pipeline: 0 };
      perCurrency.set(month, b);
    }
    return b;
  }

  for (const inv of paid) {
    if (!inv.paidAt) continue;
    const b = bucket(inv.currency, monthKey(inv.paidAt));
    b.realised += Number(inv.total);
  }
  for (const inv of pipeline) {
    const b = bucket(inv.currency, monthKey(inv.issuedAt));
    b.pipeline += Number(inv.total);
  }

  const monthKeys = monthsBetween(range.from, now);

  const series: RevenueSeries[] = [];
  for (const [currency, perMonth] of buckets) {
    const out: RevenueMonth[] = monthKeys.map((m) => {
      const b = perMonth.get(m) ?? { realised: 0, pipeline: 0 };
      return { month: m, realised: round1(b.realised), pipeline: round1(b.pipeline) };
    });
    const totals = out.reduce(
      (a, m) => ({ realised: a.realised + m.realised, pipeline: a.pipeline + m.pipeline }),
      { realised: 0, pipeline: 0 },
    );
    series.push({ currency, months: out, totals: { realised: round1(totals.realised), pipeline: round1(totals.pipeline) } });
  }

  // Comparisons (realised-only). Use the last month in the chart as "current".
  const comparisons: Record<string, RevenueComparisons> = {};
  if (monthKeys.length > 0) {
    const lastIdx = monthKeys.length - 1;
    for (const s of series) {
      const cur = s.months[lastIdx]!.realised;
      const mom = lastIdx >= 1 ? s.months[lastIdx - 1]!.realised : 0;
      const qoq = lastIdx >= 3 ? s.months[lastIdx - 3]!.realised : 0;
      const yoy = lastIdx >= 12 ? s.months[lastIdx - 12]!.realised : 0;
      comparisons[s.currency] = {
        mom: round1(percentChange(cur, mom)),
        qoq: round1(percentChange(cur, qoq)),
        yoy: round1(percentChange(cur, yoy)),
      };
    }
  }

  return { series, comparisons };
}

export { type Period };
