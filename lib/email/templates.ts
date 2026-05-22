// Transactional email templates. Branded shell + plain-text fallback so
// inboxes that don't render HTML (or that strip it for security) still get a
// usable message.

import "server-only";

import { db } from "@/lib/db";
import { sendEmail } from "@/lib/email/resend";

const BRAND = "Sales SaaS";

function publicUrl(path: string): string {
  const root = process.env.NEXT_PUBLIC_ROOT_DOMAIN ?? "localhost";
  const isLocal = process.env.NODE_ENV !== "production";
  const proto = isLocal ? "http" : "https";
  const port = isLocal ? ":3000" : "";
  return `${proto}://${root}${port}${path}`;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

type ShellOptions = {
  preheader?: string; // hidden inbox-preview text
  bodyHtml: string;
  ctaLabel?: string;
  ctaHref?: string;
  footnote?: string;
};

function htmlShell(title: string, opts: ShellOptions): string {
  const preheader = opts.preheader
    ? `<div style="display:none;font-size:0;line-height:0;max-height:0;max-width:0;opacity:0;overflow:hidden;">${escapeHtml(opts.preheader)}</div>`
    : "";
  const cta =
    opts.ctaLabel && opts.ctaHref
      ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:24px 0">
           <tr>
             <td bgcolor="#111111" style="border-radius:8px">
               <a href="${escapeHtml(opts.ctaHref)}" style="display:inline-block;padding:12px 22px;color:#ffffff;text-decoration:none;font-weight:600;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,sans-serif;font-size:14px">${escapeHtml(opts.ctaLabel)}</a>
             </td>
           </tr>
         </table>`
      : "";
  const footnote = opts.footnote
    ? `<p style="font-size:12px;color:#888;margin:24px 0 0">${escapeHtml(opts.footnote)}</p>`
    : "";

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${escapeHtml(title)}</title>
</head>
<body style="margin:0;padding:0;background:#f6f6f7;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,sans-serif;color:#111">
${preheader}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f6f6f7;padding:32px 16px">
  <tr><td align="center">
    <table role="presentation" width="560" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;background:#ffffff;border:1px solid #eaeaea;border-radius:12px;overflow:hidden">
      <tr>
        <td style="padding:20px 28px;border-bottom:1px solid #eaeaea">
          <strong style="font-size:13px;letter-spacing:2px;text-transform:uppercase;color:#666">${escapeHtml(BRAND)}</strong>
        </td>
      </tr>
      <tr>
        <td style="padding:28px">
          ${opts.bodyHtml}
          ${cta}
          ${footnote}
        </td>
      </tr>
      <tr>
        <td style="padding:16px 28px;border-top:1px solid #eaeaea;background:#fafafa;font-size:11px;color:#888">
          Sent by ${escapeHtml(BRAND)}. Reply to this address if you have questions.
        </td>
      </tr>
    </table>
  </td></tr>
</table>
</body>
</html>`;
}

// --- Quote sent ---

export async function sendQuoteEmail(quoteId: string, shareToken: string): Promise<void> {
  const quote = await db.$raw.quote.findUnique({
    where: { id: quoteId },
    include: {
      company: { select: { name: true } },
      contact: { select: { name: true, email: true } },
    },
  });
  if (!quote || !quote.contact.email) {
    console.error(
      `sendQuoteEmail: skipped (quote=${quoteId}, contact email=${quote?.contact.email ?? "none"})`,
    );
    return;
  }

  const link = publicUrl(`/q/${shareToken}`);
  const subject = `${quote.company.name} sent you quote ${quote.quoteNumber}`;
  const total = `${quote.currency} ${quote.total.toString()}`;

  const bodyHtml = `
<h1 style="font-size:18px;margin:0 0 8px;font-weight:600">Quote ${escapeHtml(quote.quoteNumber)}</h1>
<p style="margin:0 0 12px;color:#444;font-size:14px">Hi ${escapeHtml(quote.contact.name)},</p>
<p style="margin:0 0 12px;color:#444;font-size:14px">
  ${escapeHtml(quote.company.name)} has prepared a quote for you.
  Total: <strong>${escapeHtml(total)}</strong>${quote.validUntil ? `, valid until <strong>${quote.validUntil.toLocaleDateString()}</strong>` : ""}.
</p>`;

  const text = [
    `Quote ${quote.quoteNumber}`,
    ``,
    `Hi ${quote.contact.name},`,
    ``,
    `${quote.company.name} has prepared a quote for you. Total: ${total}.`,
    quote.validUntil ? `Valid until: ${quote.validUntil.toLocaleDateString()}` : null,
    ``,
    `Review and accept: ${link}`,
  ]
    .filter(Boolean)
    .join("\n");

  await sendEmail({
    to: quote.contact.email,
    subject,
    html: htmlShell(subject, {
      preheader: `Quote ${quote.quoteNumber} · ${total}`,
      bodyHtml,
      ctaLabel: "Review and accept",
      ctaHref: link,
      footnote: link,
    }),
    text,
  });
}

// --- Invoice issued ---

export async function sendInvoiceEmail(invoiceId: string, shareToken: string): Promise<void> {
  const invoice = await db.$raw.invoice.findUnique({
    where: { id: invoiceId },
    include: {
      company: { select: { name: true } },
      contact: { select: { name: true, email: true } },
    },
  });
  if (!invoice || !invoice.contact.email) {
    console.error(
      `sendInvoiceEmail: skipped (invoice=${invoiceId}, contact email=${invoice?.contact.email ?? "none"})`,
    );
    return;
  }

  const link = publicUrl(`/i/${shareToken}`);
  const total = `${invoice.currency} ${invoice.total.toString()}`;
  const subject = `Invoice ${invoice.invoiceNumber} from ${invoice.company.name}`;

  const bodyHtml = `
<h1 style="font-size:18px;margin:0 0 8px;font-weight:600">Invoice ${escapeHtml(invoice.invoiceNumber)}</h1>
<p style="margin:0 0 12px;color:#444;font-size:14px">Hi ${escapeHtml(invoice.contact.name)},</p>
<p style="margin:0 0 12px;color:#444;font-size:14px">
  ${escapeHtml(invoice.company.name)} has issued an invoice.
  Total: <strong>${escapeHtml(total)}</strong>.
  Due: <strong>${invoice.dueDate.toLocaleDateString()}</strong>.
</p>`;

  const text = [
    `Invoice ${invoice.invoiceNumber}`,
    ``,
    `Hi ${invoice.contact.name},`,
    ``,
    `${invoice.company.name} has issued an invoice. Total: ${total}.`,
    `Due: ${invoice.dueDate.toLocaleDateString()}`,
    ``,
    `View and pay: ${link}`,
  ].join("\n");

  await sendEmail({
    to: invoice.contact.email,
    subject,
    html: htmlShell(subject, {
      preheader: `Invoice ${invoice.invoiceNumber} · ${total}`,
      bodyHtml,
      ctaLabel: "View and pay",
      ctaHref: link,
      footnote: link,
    }),
    text,
  });
}

// --- Payment received ---

export async function sendPaymentReceivedEmail(invoiceId: string): Promise<void> {
  const invoice = await db.$raw.invoice.findUnique({
    where: { id: invoiceId },
    include: {
      company: {
        select: {
          name: true,
          users: { where: { roles: { has: "COMPANY_ADMIN" } }, select: { email: true } },
        },
      },
      contact: { select: { name: true, email: true } },
    },
  });
  if (!invoice) return;

  const total = `${invoice.currency} ${invoice.total.toString()}`;

  // Receipt to the contact
  if (invoice.contact.email) {
    const subject = `Payment received: ${invoice.invoiceNumber}`;
    const bodyHtml = `
<h1 style="font-size:18px;margin:0 0 8px;font-weight:600">Thank you — payment received</h1>
<p style="margin:0 0 12px;color:#444;font-size:14px">Hi ${escapeHtml(invoice.contact.name)},</p>
<p style="margin:0 0 12px;color:#444;font-size:14px">
  We've received your payment of <strong>${escapeHtml(total)}</strong> for invoice
  <strong>${escapeHtml(invoice.invoiceNumber)}</strong>.
</p>`;
    const text = `Payment received for invoice ${invoice.invoiceNumber}. Total: ${total}. Reference: ${invoice.paymentRef ?? "—"}.`;
    await sendEmail({
      to: invoice.contact.email,
      subject,
      html: htmlShell(subject, {
        preheader: `Receipt · ${total}`,
        bodyHtml,
        footnote: `Reference: ${invoice.paymentRef ?? "—"}`,
      }),
      text,
    });
  }

  // Heads-up to the company's admins
  const adminEmails = invoice.company.users.map((u) => u.email).filter(Boolean);
  if (adminEmails.length > 0) {
    const subject = `Paid: ${invoice.invoiceNumber} (${total})`;
    const bodyHtml = `
<p style="margin:0;color:#444;font-size:14px">
  ${escapeHtml(invoice.contact.name)} paid invoice
  <strong>${escapeHtml(invoice.invoiceNumber)}</strong> — <strong>${escapeHtml(total)}</strong>.
</p>`;
    await sendEmail({
      to: adminEmails,
      subject,
      html: htmlShell(subject, { preheader: `Paid · ${total}`, bodyHtml }),
      text: `${invoice.contact.name} paid ${invoice.invoiceNumber} (${total}).`,
    });
  }
}
