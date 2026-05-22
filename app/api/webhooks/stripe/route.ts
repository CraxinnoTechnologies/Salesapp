// Stripe webhook handler.
//
// CLAUDE.md invariant #4: signature must be verified before doing anything.
// On verification failure: 400, log the failure (without the body).
//
// Mirrors Stripe subscription state into our local Subscription record. When
// STRIPE_* env vars are missing, the route returns 503 so misconfigured
// webhooks are visible instead of silently dropped.

import { revalidateTag } from "next/cache";
import type { NextRequest } from "next/server";
import Stripe from "stripe";

import { db } from "@/lib/db";
import { isStripeConfigured, verifyWebhookSignature } from "@/lib/payments/stripe";
import { TENANT_CACHE_TAG } from "@/lib/tenant-resolve";
import { mapStripeStatusToInternal } from "@/server/services/billing";
import { markInvoicePaidById } from "@/server/services/invoices";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest): Promise<Response> {
  if (!isStripeConfigured() || !process.env.STRIPE_WEBHOOK_SECRET) {
    return new Response(JSON.stringify({ error: "Stripe is not configured" }), {
      status: 503,
      headers: { "content-type": "application/json" },
    });
  }

  const signature = req.headers.get("stripe-signature");
  if (!signature) {
    console.error("Stripe webhook: missing signature header");
    return new Response("Missing signature", { status: 400 });
  }

  const rawBody = await req.text();

  let event: Stripe.Event;
  try {
    event = verifyWebhookSignature(rawBody, signature);
  } catch (err) {
    console.error("Stripe webhook: signature verification failed", err);
    return new Response("Invalid signature", { status: 400 });
  }

  try {
    await dispatch(event);
  } catch (err) {
    console.error(`Stripe webhook handler failed for ${event.type}:`, err);
    return new Response("Handler error", { status: 500 });
  }

  return new Response(JSON.stringify({ received: true }), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

async function dispatch(event: Stripe.Event): Promise<void> {
  switch (event.type) {
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted":
    case "customer.subscription.trial_will_end":
      await handleSubscriptionEvent(event.data.object as Stripe.Subscription);
      break;

    case "invoice.payment_succeeded":
    case "invoice.payment_failed":
    case "invoice.paid":
      await handleInvoiceEvent(event.data.object as Stripe.Invoice);
      break;

    case "checkout.session.completed":
      await handleCheckoutCompleted(event.data.object as Stripe.Checkout.Session);
      break;

    default:
      // Not interesting — accept and move on so Stripe doesn't retry.
      break;
  }
}

async function handleSubscriptionEvent(sub: Stripe.Subscription): Promise<void> {
  const local = await db.$raw.subscription.findFirst({
    where: { stripeSubscriptionId: sub.id },
    select: { id: true, companyId: true },
  });
  if (!local) {
    console.warn(`Stripe webhook: no local subscription for ${sub.id}; ignoring`);
    return;
  }

  // Period fields moved to items in recent Stripe API versions. Read the
  // first item's period if the top-level fields are absent.
  const firstItem = sub.items.data[0];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const periodStart = (sub as any).current_period_start ?? firstItem?.current_period_start;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const periodEnd = (sub as any).current_period_end ?? firstItem?.current_period_end;

  await db.$raw.subscription.update({
    where: { id: local.id },
    data: {
      status: mapStripeStatusToInternal(sub.status),
      currentPeriodStart: periodStart ? new Date(periodStart * 1000) : undefined,
      currentPeriodEnd: periodEnd ? new Date(periodEnd * 1000) : undefined,
      trialEndsAt: sub.trial_end ? new Date(sub.trial_end * 1000) : null,
      cancelAt: sub.cancel_at ? new Date(sub.cancel_at * 1000) : null,
    },
  });
  // Layout caches subscription state via TENANT_CACHE_TAG. Bust it so the
  // banner reflects new trial/past-due/active state on the next request
  // instead of after the 60s TTL.
  revalidateTag(TENANT_CACHE_TAG);
}

async function handleCheckoutCompleted(session: Stripe.Checkout.Session): Promise<void> {
  // App-level invoice payments set client_reference_id = local Invoice id.
  const invoiceId = session.client_reference_id ?? session.metadata?.invoiceId;
  if (!invoiceId) {
    console.warn(`Stripe checkout.session.completed without invoice id: ${session.id}`);
    return;
  }
  if (session.payment_status !== "paid") return;
  await markInvoicePaidById(invoiceId, `stripe:${session.id}`);
}

async function handleInvoiceEvent(invoice: Stripe.Invoice): Promise<void> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const subId: string | null = (invoice as any).subscription ?? null;
  if (!subId) return;

  const local = await db.$raw.subscription.findFirst({
    where: { stripeSubscriptionId: subId },
    select: { id: true },
  });
  if (!local) return;

  // For Phase 1 we don't persist Stripe invoices into our local Invoice model
  // — those are app-level (issued by Companies to their Clients) and live in
  // a different table. We only need to know whether the subscription stays
  // healthy; the subscription.* events above handle status mirroring.
}
