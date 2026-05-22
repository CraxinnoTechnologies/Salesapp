// Authoritative money math — server-only. Uses Prisma's Decimal so values
// round-trip cleanly into Postgres without precision drift.
//
// CLAUDE.md invariant #3: all money flows as Decimal/string. Never floats.
// This file rounds to 2 decimal places at the line-item AND document totals
// to keep printed PDFs consistent with stored values.
//
// For the client-side quote builder's *live preview*, see
// `lib/money-preview.ts` — that file uses plain Number math to avoid pulling
// the Decimal runtime into the browser bundle. The server still recomputes
// from the raw inputs on every mutation, so the preview is advisory only.

import "server-only";

import { Decimal } from "@prisma/client/runtime/library";

export type RawLineItem = {
  qty: string | number;
  unitPrice: string | number;
  taxRate?: string | number; // percent
};

export type ComputedLineItem = {
  subtotal: Decimal; // qty * unitPrice
  taxAmount: Decimal; // subtotal * taxRate / 100
  total: Decimal; // subtotal + taxAmount
};

export type DocumentTotals = {
  subtotal: Decimal;
  taxAmount: Decimal;
  total: Decimal;
};

function dec(value: string | number | undefined | null): Decimal {
  if (value === undefined || value === null || value === "") return new Decimal(0);
  return new Decimal(value);
}

function round2(d: Decimal): Decimal {
  return d.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
}

export function computeLineItem(item: RawLineItem): ComputedLineItem {
  const qty = dec(item.qty);
  const unitPrice = dec(item.unitPrice);
  const taxRate = dec(item.taxRate);

  const subtotal = round2(qty.mul(unitPrice));
  const taxAmount = round2(subtotal.mul(taxRate).div(100));
  const total = round2(subtotal.plus(taxAmount));

  return { subtotal, taxAmount, total };
}

export function computeTotals(items: RawLineItem[]): DocumentTotals {
  let subtotal = new Decimal(0);
  let taxAmount = new Decimal(0);

  for (const item of items) {
    const c = computeLineItem(item);
    subtotal = subtotal.plus(c.subtotal);
    taxAmount = taxAmount.plus(c.taxAmount);
  }

  return {
    subtotal: round2(subtotal),
    taxAmount: round2(taxAmount),
    total: round2(subtotal.plus(taxAmount)),
  };
}

// String helpers for UI / PDF without losing precision.
export function formatMoney(amount: Decimal | string | number, currency: string): string {
  const d = dec(amount as never);
  return `${currency} ${d.toFixed(2)}`;
}
