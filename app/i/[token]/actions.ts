"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Decimal } from "@prisma/client/runtime/library";

import { db } from "@/lib/db";
import {
  createInvoiceCheckoutSession,
  isStripeConfigured,
} from "@/lib/payments/stripe";
import {
  createInvoicePaymentLink,
  isRazorpayConfigured,
} from "@/lib/payments/razorpay";

export type PayActionResult = { error?: string } | null;

function originFromHeaders(h: Headers): string {
  const host = h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? "http";
  return `${proto}://${host}`;
}

function toMinorUnits(amount: Decimal | string, currency: string): number {
  // Minor units: zero-decimal currencies use the integer value as-is; everything
  // else multiplies by 100. v1 covers USD, INR, EUR, GBP, AUD, CAD, SGD — all
  // two-decimal.
  void currency;
  return new Decimal(amount).mul(100).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();
}

export async function payWithStripeAction(token: string): Promise<PayActionResult> {
  if (!isStripeConfigured()) return { error: "Stripe payments aren't configured for this workspace." };

  const invoice = await db.$raw.invoice.findUnique({
    where: { shareToken: token },
    include: {
      company: { select: { stripeCustomerId: true, name: true } },
      contact: { select: { name: true, email: true } },
    },
  });
  if (!invoice) return { error: "Invoice not found" };

  const h = await headers();
  const origin = originFromHeaders(h);

  const session = await createInvoiceCheckoutSession({
    invoiceId: invoice.id,
    stripeCustomerId: invoice.company.stripeCustomerId,
    contactEmail: invoice.contact.email,
    currency: invoice.currency,
    totalCents: toMinorUnits(invoice.total, invoice.currency),
    description: `Invoice ${invoice.invoiceNumber} · ${invoice.company.name}`,
    successUrl: `${origin}/i/${token}?paid=1`,
    cancelUrl: `${origin}/i/${token}`,
  });

  if (!session) return { error: "Could not create Stripe Checkout session" };
  redirect(session.url);
}

export async function payWithRazorpayAction(token: string): Promise<PayActionResult> {
  if (!isRazorpayConfigured()) {
    return { error: "Razorpay isn't configured for this workspace." };
  }
  const invoice = await db.$raw.invoice.findUnique({
    where: { shareToken: token },
    include: {
      contact: { select: { name: true, email: true, phone: true } },
      company: { select: { name: true } },
    },
  });
  if (!invoice) return { error: "Invoice not found" };

  const h = await headers();
  const origin = originFromHeaders(h);

  const link = await createInvoicePaymentLink({
    invoiceId: invoice.id,
    amountMinor: toMinorUnits(invoice.total, invoice.currency),
    currency: invoice.currency,
    description: `Invoice ${invoice.invoiceNumber} · ${invoice.company.name}`,
    customer: {
      name: invoice.contact.name,
      email: invoice.contact.email,
      contact: invoice.contact.phone,
    },
    callbackUrl: `${origin}/i/${token}?paid=1`,
  });

  if (!link) return { error: "Could not create Razorpay payment link" };
  redirect(link.shortUrl);
}
