// Period math used across analytics services. Pure — no DB, no env reads.
//
// All ranges are half-open: [from, to). The previous-period helper returns a
// range of the same width immediately before `from`, so MoM, QoQ, YoY can all
// be expressed by varying the unit.

export type Period = "MONTH" | "QUARTER" | "YEAR" | "ALL";

export type Range = { from: Date; to: Date };

export function rangeFor(period: Period, now: Date = new Date()): Range {
  switch (period) {
    case "MONTH": {
      const to = new Date(now);
      const from = new Date(now);
      from.setMonth(from.getMonth() - 1);
      return { from, to };
    }
    case "QUARTER": {
      const to = new Date(now);
      const from = new Date(now);
      from.setMonth(from.getMonth() - 3);
      return { from, to };
    }
    case "YEAR": {
      const to = new Date(now);
      const from = new Date(now);
      from.setFullYear(from.getFullYear() - 1);
      return { from, to };
    }
    case "ALL": {
      return { from: new Date(0), to: now };
    }
  }
}

/** Same-width range immediately before `range`. */
export function previousRange(range: Range): Range {
  const width = range.to.getTime() - range.from.getTime();
  return {
    from: new Date(range.from.getTime() - width),
    to: new Date(range.from.getTime()),
  };
}

/** % change. Returns 0 if previous was zero (avoid Infinity). */
export function percentChange(current: number, previous: number): number {
  if (previous === 0) return current === 0 ? 0 : 100;
  return ((current - previous) / previous) * 100;
}

/** Round to 1 decimal for display. */
export function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/** Bucket key like `2026-05` for a Date. */
export function monthKey(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

/** All month keys (inclusive) from `from` to `to`, in ascending order. */
export function monthsBetween(from: Date, to: Date): string[] {
  const out: string[] = [];
  const cursor = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), 1));
  const end = new Date(Date.UTC(to.getUTCFullYear(), to.getUTCMonth(), 1));
  while (cursor.getTime() <= end.getTime()) {
    out.push(monthKey(cursor));
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }
  return out;
}
