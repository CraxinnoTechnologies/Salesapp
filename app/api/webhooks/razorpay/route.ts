// Razorpay webhook. Verifies signature, then routes payment_link.paid /
// payment.captured events to mark the local Invoice as PAID.

import type { NextRequest } from "next/server";

import { markInvoicePaidById } from "@/server/services/invoices";
import {
  isRazorpayConfigured,
  verifyRazorpayWebhookSignature,
} from "@/lib/payments/razorpay";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest): Promise<Response> {
  if (!isRazorpayConfigured() || !process.env.RAZORPAY_WEBHOOK_SECRET) {
    return new Response(JSON.stringify({ error: "Razorpay is not configured" }), {
      status: 503,
      headers: { "content-type": "application/json" },
    });
  }

  const signature = req.headers.get("x-razorpay-signature");
  if (!signature) {
    console.error("Razorpay webhook: missing signature header");
    return new Response("Missing signature", { status: 400 });
  }

  const rawBody = await req.text();
  if (!verifyRazorpayWebhookSignature(rawBody, signature)) {
    console.error("Razorpay webhook: signature verification failed");
    return new Response("Invalid signature", { status: 400 });
  }

  let event: { event: string; payload: Record<string, unknown> };
  try {
    event = JSON.parse(rawBody);
  } catch (err) {
    console.error("Razorpay webhook: malformed JSON", err);
    return new Response("Bad request", { status: 400 });
  }

  try {
    await dispatch(event);
  } catch (err) {
    console.error(`Razorpay webhook handler failed for ${event.event}:`, err);
    return new Response("Handler error", { status: 500 });
  }

  return new Response(JSON.stringify({ received: true }), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

async function dispatch(event: { event: string; payload: Record<string, unknown> }): Promise<void> {
  switch (event.event) {
    case "payment_link.paid": {
      const link = (event.payload as { payment_link?: { entity?: { notes?: { invoiceId?: string }; id?: string } } })
        .payment_link?.entity;
      const invoiceId = link?.notes?.invoiceId;
      const paymentId = link?.id;
      if (invoiceId && paymentId) {
        await markInvoicePaidById(invoiceId, `razorpay:${paymentId}`);
      }
      break;
    }
    case "payment.captured": {
      // Fallback path: matching by `notes.invoiceId` on the parent order.
      const pay = (event.payload as { payment?: { entity?: { notes?: { invoiceId?: string }; id?: string } } })
        .payment?.entity;
      const invoiceId = pay?.notes?.invoiceId;
      const paymentId = pay?.id;
      if (invoiceId && paymentId) {
        await markInvoicePaidById(invoiceId, `razorpay:${paymentId}`);
      }
      break;
    }
    default:
      break;
  }
}
