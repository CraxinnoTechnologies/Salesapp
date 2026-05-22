// Resend client — env-gated like Stripe. With RESEND_API_KEY absent the send
// becomes a console-only log so the rest of the flow keeps working.
//
// Outbound domain configured via EMAIL_FROM. SPF / DKIM / DMARC are configured
// on the Resend dashboard, not in code.

import "server-only";

import { Resend } from "resend";

let cached: Resend | null = null;

export function getResend(): Resend | null {
  if (cached) return cached;
  const key = process.env.RESEND_API_KEY;
  if (!key) return null;
  cached = new Resend(key);
  return cached;
}

export function emailFrom(): string {
  return process.env.EMAIL_FROM ?? "noreply@yoursite.com";
}

export type SendEmailInput = {
  to: string | string[];
  subject: string;
  html: string;
  text?: string;
  replyTo?: string;
};

export async function sendEmail(input: SendEmailInput): Promise<{ id: string | null }> {
  const resend = getResend();
  const recipients = Array.isArray(input.to) ? input.to : [input.to];

  if (!resend) {
    console.error(
      `[email:logged-only] to=${recipients.join(",")} subject=${JSON.stringify(input.subject)}`,
    );
    return { id: null };
  }

  const result = await resend.emails.send({
    from: emailFrom(),
    to: recipients,
    subject: input.subject,
    html: input.html,
    text: input.text,
    replyTo: input.replyTo,
  });

  if (result.error) {
    console.error("[email:resend-error]", result.error);
    return { id: null };
  }
  return { id: result.data?.id ?? null };
}
