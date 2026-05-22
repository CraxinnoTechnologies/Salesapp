// Client-safe money math for live previews in the quote/invoice builder.
// Uses Number arithmetic — fine for advisory display because:
//   1. We round to 2dp at every step (line subtotal, line tax, line total,
//      document totals), matching the server-side Decimal behaviour.
//   2. The server recomputes from the raw string inputs on every mutation,
//      so the preview never becomes the source of truth.
//
// If a quote ever crosses thresholds where floating-point precision matters
// (~ items > 1e10), the preview will round slightly differently than the
// server. The persisted values stay correct.

export type RawLineItem = {
  qty: string | number;
  unitPrice: string | number;
  taxRate?: string | number;
};

export type ComputedLineItem = {
  subtotal: string;
  taxAmount: string;
  total: string;
};

export type DocumentTotals = {
  subtotal: string;
  taxAmount: string;
  total: string;
};

function num(value: string | number | undefined | null): number {
  if (value === undefined || value === null || value === "") return 0;
  const n = typeof value === "string" ? parseFloat(value) : value;
  return Number.isFinite(n) ? n : 0;
}

function round2(n: number): number {
  // Bias positive numbers slightly to avoid 0.005 → 0.00 surprises in JS rounding.
  return Math.round(n * 100 + Number.EPSILON) / 100;
}

function fmt(n: number): string {
  return n.toFixed(2);
}

export function computeLineItem(item: RawLineItem): ComputedLineItem {
  const subtotal = round2(num(item.qty) * num(item.unitPrice));
  const taxAmount = round2((subtotal * num(item.taxRate)) / 100);
  const total = round2(subtotal + taxAmount);
  return { subtotal: fmt(subtotal), taxAmount: fmt(taxAmount), total: fmt(total) };
}

export function computeTotals(items: RawLineItem[]): DocumentTotals {
  let subtotal = 0;
  let taxAmount = 0;
  for (const item of items) {
    const c = computeLineItem(item);
    subtotal += parseFloat(c.subtotal);
    taxAmount += parseFloat(c.taxAmount);
  }
  subtotal = round2(subtotal);
  taxAmount = round2(taxAmount);
  return { subtotal: fmt(subtotal), taxAmount: fmt(taxAmount), total: fmt(round2(subtotal + taxAmount)) };
}

export function formatMoney(amount: string | number, currency: string): string {
  return `${currency} ${fmt(num(amount))}`;
}
