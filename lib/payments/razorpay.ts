// Razorpay scaffold for app-level invoice payments. Env-gated like Stripe.
//
// Uses raw fetch to the Razorpay REST API to avoid pulling in the full SDK
// (which is CommonJS + heavy). Razorpay Payment Links are the simplest path —
// they generate a hosted page the contact can pay from, and the webhook
// notifies us on `payment_link.paid`.
//
// Webhook signature scheme: HMAC-SHA256 over the raw request body using
// RAZORPAY_WEBHOOK_SECRET. The signature is sent in `X-Razorpay-Signature`.

import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";

export function isRazorpayConfigured(): boolean {
  return Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
}

function basicAuth(): string {
  const id = process.env.RAZORPAY_KEY_ID!;
  const secret = process.env.RAZORPAY_KEY_SECRET!;
  return "Basic " + Buffer.from(`${id}:${secret}`).toString("base64");
}

export type CreatePaymentLinkInput = {
  invoiceId: string;
  amountMinor: number; // paise for INR
  currency: string; // "INR"
  description: string;
  customer: {
    name: string;
    email?: string | null;
    contact?: string | null;
  };
  callbackUrl: string;
};

export async function createInvoicePaymentLink(
  input: CreatePaymentLinkInput,
): Promise<{ shortUrl: string; id: string } | null> {
  if (!isRazorpayConfigured()) return null;

  const body = {
    amount: input.amountMinor,
    currency: input.currency.toUpperCase(),
    accept_partial: false,
    description: input.description,
    customer: {
      name: input.customer.name,
      email: input.customer.email ?? undefined,
      contact: input.customer.contact ?? undefined,
    },
    notify: { sms: false, email: false }, // we send our own email via Resend
    reminder_enable: false,
    callback_url: input.callbackUrl,
    callback_method: "get",
    notes: { invoiceId: input.invoiceId },
  };

  const res = await fetch("https://api.razorpay.com/v1/payment_links", {
    method: "POST",
    headers: {
      Authorization: basicAuth(),
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text();
    console.error("[razorpay] payment_link create failed:", res.status, text);
    return null;
  }
  const data = (await res.json()) as { id: string; short_url: string };
  return { id: data.id, shortUrl: data.short_url };
}

export function verifyRazorpayWebhookSignature(rawBody: string, signature: string): boolean {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  // timingSafeEqual requires equal-length buffers.
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
