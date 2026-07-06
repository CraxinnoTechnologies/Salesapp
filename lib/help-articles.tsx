// Help center content. Keeping this as a TS map for now — simpler than MDX,
// version-controlled, fast. Each article has a slug and a render function
// returning ReactNode so we can keep links + formatting native.

import type { ReactNode } from "react";

export type HelpArticle = {
  slug: string;
  title: string;
  description: string;
  section: "Getting started" | "Sales" | "Delivery" | "Security";
  body: () => ReactNode;
};

export const HELP_ARTICLES: HelpArticle[] = [
  {
    slug: "create-your-workspace",
    title: "Create your workspace",
    description: "How signup, subdomains, and the 14-day trial work.",
    section: "Getting started",
    body: () => (
      <>
        <p>
          A <strong>workspace</strong> is your company&rsquo;s instance — your data, your
          team, your branded URL. Sign up at <code>/signup</code> and choose a
          subdomain. We&rsquo;ll create your workspace at{" "}
          <code>&lt;your-subdomain&gt;.yoursite.com</code> and log you in as the
          first admin.
        </p>
        <p>
          Every new workspace gets a 14-day free trial with no credit card
          required. Add a card before the trial ends to keep going.
        </p>
      </>
    ),
  },
  {
    slug: "invite-teammates",
    title: "Invite teammates",
    description: "Send invitations, choose roles, and revoke access.",
    section: "Getting started",
    body: () => (
      <>
        <p>
          Visit <code>/settings/team</code> as a company admin. Enter the
          invitee&rsquo;s email and pick one or more roles. We generate a one-time
          invitation link — copy and share it however you like.
        </p>
        <p>Roles:</p>
        <ul>
          <li>
            <strong>Company Admin</strong> — full access including billing and
            team management.
          </li>
          <li>
            <strong>Manager</strong> — full visibility across sales and delivery,
            no billing.
          </li>
          <li>
            <strong>Sales Rep</strong> — own leads and quotes only; appears on
            the leaderboard.
          </li>
          <li>
            <strong>Team Member</strong> — only projects they&rsquo;re assigned to.
          </li>
          <li>
            <strong>Client</strong> — their own projects and invoices, via the
            client portal.
          </li>
        </ul>
      </>
    ),
  },
  {
    slug: "send-a-quote",
    title: "Send your first quote",
    description: "Build line items, send, and let your contact accept anonymously.",
    section: "Sales",
    body: () => (
      <>
        <p>
          From <code>/quotes/new</code>, pick a contact, add line items with
          quantity, unit price, and (optional) tax rate. Totals compute live.
          When you hit <strong>Send</strong>, we mint a share token and email
          your contact a link to the public quote view.
        </p>
        <p>
          Your contact reviews the quote, downloads the PDF, and clicks
          <strong> Accept</strong>. We auto-create an invoice with the same
          totals and mark the original lead as <em>WON</em>.
        </p>
      </>
    ),
  },
  {
    slug: "accept-payments",
    title: "Accept payments on invoices",
    description: "Wire Stripe Checkout (global) and Razorpay (India).",
    section: "Sales",
    body: () => (
      <>
        <p>
          Add <code>STRIPE_SECRET_KEY</code> and <code>STRIPE_WEBHOOK_SECRET</code>{" "}
          to enable card payments. For Indian customers, add the{" "}
          <code>RAZORPAY_*</code> trio — INR invoices automatically surface a
          Razorpay button instead of Stripe.
        </p>
        <p>
          Webhooks are verified by signature. On payment_succeeded the invoice
          flips to <code>PAID</code> and both the contact and your company admins
          get receipt emails.
        </p>
      </>
    ),
  },
  {
    slug: "two-factor",
    title: "Enable two-factor authentication",
    description: "Required before viewing project credentials.",
    section: "Security",
    body: () => (
      <>
        <p>
          Visit <code>/settings/security</code> and click{" "}
          <strong>Start enrollment</strong>. Scan the QR with Google Authenticator,
          Authy, 1Password, or any TOTP app. Enter the 6-digit code to confirm.
        </p>
        <p>
          After enrollment, viewing a project credential will prompt for a code.
          Successful checks grant a 10-minute window during which subsequent
          reveals skip the prompt. Every reveal is logged with your name, IP,
          and timestamp.
        </p>
      </>
    ),
  },
  {
    slug: "credentials",
    title: "Store project credentials safely",
    description: "AES-256-GCM at rest, 2FA-gated reveal, full audit log.",
    section: "Security",
    body: () => (
      <>
        <p>
          On any project&rsquo;s <strong>Credentials</strong> tab you can store
          login/api-key/ssh/database values. Each value is encrypted with
          AES-256-GCM using a per-row random IV; the plaintext never appears in
          logs, list responses, or anywhere outside a successful reveal call.
        </p>
        <p>
          Revealing a credential requires an active 2FA grant and writes a row
          to the access log. The plaintext auto-masks after 30 seconds.
        </p>
      </>
    ),
  },
];

export function findArticle(slug: string): HelpArticle | undefined {
  return HELP_ARTICLES.find((a) => a.slug === slug);
}

export function articlesBySection(): Record<string, HelpArticle[]> {
  const out: Record<string, HelpArticle[]> = {};
  for (const a of HELP_ARTICLES) {
    out[a.section] = out[a.section] ?? [];
    out[a.section]!.push(a);
  }
  return out;
}
