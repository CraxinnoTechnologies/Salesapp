import { describe, expect, it } from "vitest";
import { Decimal } from "@prisma/client/runtime/library";

import {
  computeLineItem,
  computeTotals,
  formatMoney,
} from "@/server/services/money";

const eq = (a: Decimal, b: string) => expect(a.toFixed(2)).toBe(b);

describe("computeLineItem", () => {
  it("multiplies qty by unit price", () => {
    const c = computeLineItem({ qty: "3", unitPrice: "10" });
    eq(c.subtotal, "30.00");
    eq(c.taxAmount, "0.00");
    eq(c.total, "30.00");
  });

  it("applies tax rate to the subtotal", () => {
    const c = computeLineItem({ qty: "2", unitPrice: "50", taxRate: "18" });
    eq(c.subtotal, "100.00");
    eq(c.taxAmount, "18.00");
    eq(c.total, "118.00");
  });

  it("rounds half-up at 2dp", () => {
    // qty 1, unit 33.335 → subtotal 33.34 (rounded), tax 0
    const c = computeLineItem({ qty: "1", unitPrice: "33.335" });
    eq(c.subtotal, "33.34");
  });

  it("handles fractional quantities", () => {
    const c = computeLineItem({ qty: "1.5", unitPrice: "20", taxRate: "10" });
    eq(c.subtotal, "30.00");
    eq(c.taxAmount, "3.00");
    eq(c.total, "33.00");
  });

  it("zeroes out empty / null inputs", () => {
    const c = computeLineItem({ qty: "", unitPrice: "" });
    eq(c.total, "0.00");
  });
});

describe("computeTotals", () => {
  it("sums line totals correctly", () => {
    const t = computeTotals([
      { qty: "2", unitPrice: "100", taxRate: "10" }, // subtotal 200, tax 20, total 220
      { qty: "1", unitPrice: "50" }, // subtotal 50, tax 0, total 50
    ]);
    eq(t.subtotal, "250.00");
    eq(t.taxAmount, "20.00");
    eq(t.total, "270.00");
  });

  it("returns zeroes for an empty document", () => {
    const t = computeTotals([]);
    eq(t.subtotal, "0.00");
    eq(t.taxAmount, "0.00");
    eq(t.total, "0.00");
  });

  it("aggregates many lines with per-line rounding (matches PDF/UI display)", () => {
    const items = Array.from({ length: 50 }).map(() => ({
      qty: "1",
      unitPrice: "0.10",
      taxRate: "5",
    }));
    const t = computeTotals(items);
    // Each line: subtotal 0.10, tax 0.005 → rounds to 0.01, total 0.11.
    // Sum of 50: subtotal 5.00, tax 0.50, total 5.50.
    // We intentionally round per-line so the printed line items add up to
    // the document totals byte-for-byte.
    eq(t.subtotal, "5.00");
    eq(t.taxAmount, "0.50");
    eq(t.total, "5.50");
  });
});

describe("formatMoney", () => {
  it("renders with currency prefix at 2dp", () => {
    expect(formatMoney("99.5", "USD")).toBe("USD 99.50");
    expect(formatMoney(new Decimal("1234"), "INR")).toBe("INR 1234.00");
  });
});
