// Stripe client + subscription helpers.
//
// Phase 1 ships scaffolded: every call short-circuits to `null` when
// STRIPE_SECRET_KEY is absent so the app can boot and signups still create
// the local Company + Subscription rows. Once you drop test keys into
// .env.local, the same code paths come alive — no rewiring needed.
//
// The Stripe customer + subscription lifecycle:
//   1. On Company provision → `createStripeCustomer` (customer only — no
//      subscription yet, no card collected). Customer id stored on Company.
//   2. When CompanyAdmin adds a payment method in /settings/billing →
//      `attachPaymentMethodAndStartSubscription` creates the subscription
//      with two items: base + per-seat (initially 0 extra seats).
//   3. On user invite / remove → `syncSeatQuantity` updates the per-seat
//      item quantity to (totalUsers - includedSeats).
//   4. Webhooks at /api/webhooks/stripe mirror Stripe state → local
//      Subscription.status via `mapStripeStatusToInternal`.

import "server-only";

import Stripe from "stripe";

let cached: Stripe | null = null;

export function getStripe(): Stripe | null {
  if (cached) return cached;
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) return null;
  cached = new Stripe(key, {
    // Pin the API version so a Stripe library bump can't silently change
    // webhook payload shapes. Update deliberately, with a re-test.
    apiVersion: "2026-04-22.dahlia",
    typescript: true,
  });
  return cached;
}

export function isStripeConfigured(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY);
}

export type CreateCustomerInput = {
  companyId: string;
  companyName: string;
  adminEmail: string;
};

export async function createStripeCustomer(input: CreateCustomerInput): Promise<string | null> {
  const stripe = getStripe();
  if (!stripe) return null;

  const customer = await stripe.customers.create({
    name: input.companyName,
    email: input.adminEmail,
    metadata: { companyId: input.companyId },
  });
  return customer.id;
}

export type StartSubscriptionInput = {
  stripeCustomerId: string;
  basePriceId: string; // Stripe Price ID for the flat base fee
  perSeatPriceId: string; // Stripe Price ID for the metered per-seat fee
  extraSeats: number;
  trialEnd?: Date | null;
};

export async function createStripeSubscription(input: StartSubscriptionInput): Promise<{
  subscriptionId: string;
  currentPeriodStart: Date;
  currentPeriodEnd: Date;
} | null> {
  const stripe = getStripe();
  if (!stripe) return null;

  const sub = await stripe.subscriptions.create({
    customer: input.stripeCustomerId,
    items: [
      { price: input.basePriceId, quantity: 1 },
      { price: input.perSeatPriceId, quantity: Math.max(0, input.extraSeats) },
    ],
    trial_end: input.trialEnd ? Math.floor(input.trialEnd.getTime() / 1000) : undefined,
    payment_behavior: "default_incomplete",
    expand: ["latest_invoice.payment_intent"],
  });

  // Stripe API 2024+: period fields moved from the subscription to its items.
  const firstItem = sub.items.data[0];
  const periodStart = firstItem?.current_period_start ?? Math.floor(Date.now() / 1000);
  const periodEnd = firstItem?.current_period_end ?? periodStart;

  return {
    subscriptionId: sub.id,
    currentPeriodStart: new Date(periodStart * 1000),
    currentPeriodEnd: new Date(periodEnd * 1000),
  };
}

export type SyncSeatQuantityInput = {
  stripeSubscriptionId: string;
  perSeatPriceId: string;
  extraSeats: number;
};

export async function syncSeatQuantity(input: SyncSeatQuantityInput): Promise<void> {
  const stripe = getStripe();
  if (!stripe) return;

  const sub = await stripe.subscriptions.retrieve(input.stripeSubscriptionId);
  const seatItem = sub.items.data.find((i) => i.price.id === input.perSeatPriceId);
  if (!seatItem) {
    throw new Error(
      `Per-seat item ${input.perSeatPriceId} not found on subscription ${input.stripeSubscriptionId}`,
    );
  }
  if (seatItem.quantity === Math.max(0, input.extraSeats)) return;

  await stripe.subscriptionItems.update(seatItem.id, {
    quantity: Math.max(0, input.extraSeats),
    proration_behavior: "create_prorations",
  });
}

export function verifyWebhookSignature(
  rawBody: string,
  signature: string,
): Stripe.Event {
  const stripe = getStripe();
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!stripe || !secret) {
    throw new Error("Stripe webhook handler invoked without STRIPE_* env vars");
  }
  return stripe.webhooks.constructEvent(rawBody, signature, secret);
}

// -------- App-level invoice payments --------
//
// Different surface from subscription billing: each app invoice is a
// one-shot Checkout Session. The session's `client_reference_id` is set to
// the invoice id so the `checkout.session.completed` webhook can mark it
// PAID without ambiguity.

export type CreateInvoiceCheckoutInput = {
  invoiceId: string;
  stripeCustomerId: string | null;
  contactEmail: string | null;
  currency: string;
  totalCents: number; // smallest unit (e.g. cents for USD)
  description: string;
  successUrl: string;
  cancelUrl: string;
};

export async function createInvoiceCheckoutSession(
  input: CreateInvoiceCheckoutInput,
): Promise<{ url: string } | null> {
  const stripe = getStripe();
  if (!stripe) return null;

  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    payment_method_types: ["card"],
    line_items: [
      {
        price_data: {
          currency: input.currency.toLowerCase(),
          unit_amount: input.totalCents,
          product_data: { name: input.description },
        },
        quantity: 1,
      },
    ],
    client_reference_id: input.invoiceId,
    customer: input.stripeCustomerId ?? undefined,
    customer_email: input.stripeCustomerId ? undefined : input.contactEmail ?? undefined,
    success_url: input.successUrl,
    cancel_url: input.cancelUrl,
    metadata: { invoiceId: input.invoiceId },
  });

  if (!session.url) return null;
  return { url: session.url };
}
