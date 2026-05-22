import { describe, expect, it } from "vitest";

import {
  monthKey,
  monthsBetween,
  percentChange,
  previousRange,
  rangeFor,
} from "@/server/services/analytics/periods";

describe("periods.rangeFor", () => {
  const now = new Date("2026-05-15T12:00:00Z");

  it("MONTH = trailing 30-ish days", () => {
    const r = rangeFor("MONTH", now);
    expect(r.to.getTime()).toBe(now.getTime());
    expect(r.from.getUTCMonth()).toBe(3); // April (0-indexed)
  });

  it("QUARTER = trailing 3 months", () => {
    const r = rangeFor("QUARTER", now);
    expect(r.from.getUTCMonth()).toBe(1); // February
  });

  it("YEAR = trailing 12 months", () => {
    const r = rangeFor("YEAR", now);
    expect(r.from.getUTCFullYear()).toBe(2025);
    expect(r.from.getUTCMonth()).toBe(4); // May 2025
  });

  it("ALL = from epoch to now", () => {
    const r = rangeFor("ALL", now);
    expect(r.from.getTime()).toBe(0);
    expect(r.to.getTime()).toBe(now.getTime());
  });
});

describe("periods.previousRange", () => {
  it("returns the immediately preceding window of equal width", () => {
    // May has 31 days, so a [May 1, Jun 1) range has width 31 days.
    // The previous window is the 31 days *before* May 1 → starts Mar 31.
    const range = {
      from: new Date("2026-05-01T00:00:00Z"),
      to: new Date("2026-06-01T00:00:00Z"),
    };
    const prev = previousRange(range);
    expect(prev.to.toISOString()).toBe(range.from.toISOString());
    expect(prev.from.toISOString()).toBe("2026-03-31T00:00:00.000Z");
  });
});

describe("periods.percentChange", () => {
  it("100% when previous was 0 and current is positive", () => {
    expect(percentChange(10, 0)).toBe(100);
  });
  it("0% when both are zero", () => {
    expect(percentChange(0, 0)).toBe(0);
  });
  it("standard percentage formula otherwise", () => {
    expect(percentChange(150, 100)).toBe(50);
    expect(percentChange(75, 100)).toBe(-25);
  });
});

describe("periods.monthKey / monthsBetween", () => {
  it("formats year-month using UTC", () => {
    expect(monthKey(new Date("2026-05-15T23:00:00Z"))).toBe("2026-05");
    expect(monthKey(new Date("2026-01-01T00:00:00Z"))).toBe("2026-01");
  });

  it("monthsBetween is inclusive and chronological", () => {
    const list = monthsBetween(
      new Date("2026-03-15T00:00:00Z"),
      new Date("2026-06-20T00:00:00Z"),
    );
    expect(list).toEqual(["2026-03", "2026-04", "2026-05", "2026-06"]);
  });

  it("monthsBetween across a year boundary", () => {
    const list = monthsBetween(
      new Date("2025-11-15T00:00:00Z"),
      new Date("2026-02-15T00:00:00Z"),
    );
    expect(list).toEqual(["2025-11", "2025-12", "2026-01", "2026-02"]);
  });
});
