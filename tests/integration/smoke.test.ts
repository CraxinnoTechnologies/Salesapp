// End-to-end smoke test. Walks through every phase against the live dev
// server + Supabase:
//
//   Phase 0 — subdomain routing, tenant isolation
//   Phase 1 — public signup, login, role-based redirect
//   Phase 2 — contacts, leads, kanban status transitions
//   Phase 3 — quote builder, send, anonymous accept, auto-invoice,
//             PDF rendering, share-token PDF access
//   Phase 4 — project + milestone + task + 2FA enroll + credential reveal +
//             access log
//
// Skips entirely when the dev server isn't reachable on SMOKE_URL (default
// http://localhost:3000). Run it by:
//
//   pnpm dev   # in one terminal
//   pnpm test  # in another — this file participates
//
// The test creates a fresh tenant per run (subdomain `smoke-<unix-ms>`) so
// repeated runs don't collide.

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as OTPAuth from "otpauth";

// Next.js dev compiles each route on first hit — first request to a new
// endpoint can take 20–30s. 60s per `it` gives plenty of headroom.
const TEST_TIMEOUT_MS = 60_000;

const SMOKE_URL = process.env.SMOKE_URL ?? "http://localhost:3000";

// Probe up-front. Top-level await is supported in Vitest.
const isUp = await (async () => {
  try {
    const r = await fetch(SMOKE_URL, { signal: AbortSignal.timeout(2000) });
    return r.status < 500;
  } catch {
    return false;
  }
})();

const suite = isUp ? describe : describe.skip;

// ---------- helpers ----------

type Json = Record<string, unknown> | unknown[] | string | number | boolean | null;

const SUBDOMAIN = `smoke-${Date.now()}`;
const ADMIN_EMAIL = `admin@${SUBDOMAIN}.test`;
const ADMIN_PASSWORD = "SmokePassword123!";

function tenantUrl(path: string): string {
  // Reuse SMOKE_URL's port; swap localhost for `<subdomain>.localhost`.
  const u = new URL(path, SMOKE_URL);
  u.hostname = `${SUBDOMAIN}.${u.hostname}`;
  return u.toString();
}

async function trpc<T = unknown>(
  procedure: string,
  body: Json,
  opts: { url?: string; cookie?: string } = {},
): Promise<T> {
  const url = opts.url ?? tenantUrl(`/api/trpc/${procedure}`);
  const r = await fetch(url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(opts.cookie ? { cookie: opts.cookie } : {}),
    },
    body: JSON.stringify({ json: body }),
  });
  const text = await r.text();
  let parsed: { result?: { data?: { json: T } }; error?: { json: { message: string } } };
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error(`Non-JSON response from ${procedure}: ${r.status} ${text.slice(0, 200)}`);
  }
  if (parsed.error) {
    throw new Error(`tRPC ${procedure} → ${parsed.error.json.message}`);
  }
  return parsed.result!.data!.json;
}

async function trpcQuery<T = unknown>(
  procedure: string,
  input: Json,
  opts: { url?: string; cookie?: string } = {},
): Promise<T> {
  const encoded = encodeURIComponent(JSON.stringify({ json: input }));
  const url = opts.url ?? tenantUrl(`/api/trpc/${procedure}?input=${encoded}`);
  const r = await fetch(url, {
    headers: opts.cookie ? { cookie: opts.cookie } : undefined,
  });
  const text = await r.text();
  const parsed = JSON.parse(text) as {
    result?: { data?: { json: T } };
    error?: { json: { message: string } };
  };
  if (parsed.error) {
    throw new Error(`tRPC query ${procedure} → ${parsed.error.json.message}`);
  }
  return parsed.result!.data!.json;
}

async function loginAndGetCookie(email: string, password: string): Promise<string> {
  // 1. Get CSRF
  const csrfRes = await fetch(`${SMOKE_URL}/api/auth/csrf`);
  const csrfBody = (await csrfRes.json()) as { csrfToken: string };
  const csrfCookies = csrfRes.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");

  // 2. Post credentials
  const form = new URLSearchParams();
  form.set("csrfToken", csrfBody.csrfToken);
  form.set("email", email);
  form.set("password", password);
  const callbackRes = await fetch(`${SMOKE_URL}/api/auth/callback/credentials`, {
    method: "POST",
    headers: {
      "content-type": "application/x-www-form-urlencoded",
      cookie: csrfCookies,
    },
    body: form.toString(),
    redirect: "manual",
  });

  // 3. Extract session token from Set-Cookie
  const sessionCookie = callbackRes.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .find((c) => c.startsWith("authjs.session-token="));
  if (!sessionCookie) {
    throw new Error("Login failed — no session-token in Set-Cookie");
  }
  return sessionCookie;
}

// ---------- the test ----------

if (!isUp) {
  console.warn(
    `[smoke] dev server not reachable at ${SMOKE_URL} — skipping. Start with \`pnpm dev\`.`,
  );
}

suite("Phase 0–5 smoke", { timeout: TEST_TIMEOUT_MS }, () => {
  // Shared state across `it` blocks. Vitest runs `it`s in declaration order.
  const state: {
    cookie?: string;
    userId?: string;
    contactId?: string;
    leadId?: string;
    quoteId?: string;
    quoteToken?: string;
    invoiceId?: string;
    projectId?: string;
    milestoneId?: string;
    credentialId?: string;
    totpSecret?: string;
  } = {};

  beforeAll(async () => {
    // Clean up any prior smoke runs. We can't easily delete companies via the
    // public API, so we just rely on unique-per-run subdomains. Repeated runs
    // accumulate test rows but each run is self-contained.
  });

  afterAll(async () => {
    console.error(
      `[smoke] complete. Tenant http://${SUBDOMAIN}.localhost:3000 was created — you can clean up later via Supabase.`,
    );
  });

  it("provisions a brand-new tenant via /signup (Phase 1)", async () => {
    const result = await trpc<{ subdomain: string; companyId: string }>(
      "signup.createCompany",
      {
        companyName: `Smoke Test Co ${SUBDOMAIN}`,
        subdomain: SUBDOMAIN,
        adminName: "Smoke Admin",
        adminEmail: ADMIN_EMAIL,
        adminPassword: ADMIN_PASSWORD,
      },
      { url: `${SMOKE_URL}/api/trpc/signup.createCompany` },
    );
    expect(result.subdomain).toBe(SUBDOMAIN);
    expect(result.companyId).toMatch(/^[a-z0-9]+$/i);
  });

  it("logs in and routes the cookie across subdomains (Phase 0 + 1)", async () => {
    state.cookie = await loginAndGetCookie(ADMIN_EMAIL, ADMIN_PASSWORD);
    expect(state.cookie).toMatch(/^authjs\.session-token=/);

    // The cookie should also work on the tenant subdomain. Capture the user
    // id while we're here — analytics tests need to assign records to "self".
    const session = await fetch(tenantUrl("/api/auth/session"), {
      headers: { cookie: state.cookie },
    }).then(
      (r) => r.json() as Promise<{ user?: { id: string; email: string; roles: string[] } }>,
    );
    expect(session.user?.email).toBe(ADMIN_EMAIL);
    expect(session.user?.roles).toContain("COMPANY_ADMIN");
    state.userId = session.user!.id;
  });

  it("drives the /login server action and lands on the tenant subdomain (Phase 1)", async () => {
    // The block above goes straight to /api/auth/callback/credentials, so it
    // skips app/(marketing)/login/actions.ts → resolveLoginRedirect →
    // signIn({ redirectTo }) → Auth.js's `redirect` callback. That callback
    // is exactly where the v5 default silently rejects cross-subdomain URLs
    // and falls back to the apex baseUrl — a regression we want to catch.
    //
    // Drive the real server action via Next.js's progressive-enhancement POST:
    // scrape the rendered `$ACTION_*` hidden fields, then submit them back as
    // multipart/form-data with the user's email + password.
    //
    // The middleware 307-bounces auth forms from non-root hosts (bare
    // localhost) onto NEXT_PUBLIC_ROOT_DOMAIN so the session cookie domain
    // matches. fetch follows that redirect; `pageRes.url` is the canonical
    // form origin, and the final Location must land on that root's subdomain.
    const pageRes = await fetch(`${SMOKE_URL}/login`);
    expect(pageRes.status).toBe(200);
    const formUrl = new URL(pageRes.url);
    const rootHost = formUrl.hostname;
    const html = await pageRes.text();

    const pickHidden = (name: string): string => {
      const escaped = name.replace(/[$:]/g, "\\$&");
      const tag = html.match(new RegExp(`<input[^>]*\\bname="${escaped}"[^>]*/>`));
      if (!tag) throw new Error(`No <input name="${name}"> in /login HTML`);
      const valMatch = tag[0].match(/\bvalue="([^"]*)"/);
      // `$ACTION_REF_1` renders without a value attribute — treat as empty.
      if (!valMatch) return "";
      // Next.js HTML-escapes JSON-encoded attribute values.
      return valMatch[1]!.replace(/&quot;/g, '"').replace(/&amp;/g, "&");
    };

    const fd = new FormData();
    fd.set("$ACTION_REF_1", "");
    fd.set("$ACTION_1:0", pickHidden("$ACTION_1:0"));
    fd.set("$ACTION_1:1", pickHidden("$ACTION_1:1"));
    fd.set("$ACTION_KEY", pickHidden("$ACTION_KEY"));
    fd.set("email", ADMIN_EMAIL);
    fd.set("password", ADMIN_PASSWORD);

    const res = await fetch(formUrl, {
      method: "POST",
      body: fd,
      redirect: "manual",
    });

    // On success the action throws NEXT_REDIRECT → 303 with Location set to
    // resolveLoginRedirect's output. On invalid creds it returns 200 with the
    // re-rendered form, so the 303 itself proves signIn actually succeeded.
    expect(res.status).toBe(303);
    const location = res.headers.get("location") ?? "";
    const escapedRoot = rootHost.replace(/\./g, "\\.");
    expect(location).toMatch(
      new RegExp(`^https?://${SUBDOMAIN}\\.${escapedRoot}(?::\\d+)?/?$`),
    );
  });

  it("creates a contact and a lead (Phase 2)", async () => {
    const contact = await trpc<{ id: string; name: string }>(
      "contacts.create",
      {
        name: "Jane Smoke",
        email: "jane@smoke.test",
        organization: "SmokeCo Industries",
      },
      { cookie: state.cookie },
    );
    state.contactId = contact.id;
    expect(contact.name).toBe("Jane Smoke");

    const lead = await trpc<{ id: string; status: string; value: string }>(
      "leads.create",
      {
        contactId: state.contactId,
        status: "NEW",
        value: "1000",
        source: "smoke-test",
        // Assign to self so the leaderboard counts it under this user.
        assignedToId: state.userId,
      },
      { cookie: state.cookie },
    );
    state.leadId = lead.id;
    expect(lead.status).toBe("NEW");
  });

  it("moves the lead through the kanban (Phase 2)", async () => {
    const moved = await trpc<{ id: string; status: string }>(
      "leads.setStatus",
      { id: state.leadId!, status: "QUALIFIED" },
      { cookie: state.cookie },
    );
    expect(moved.status).toBe("QUALIFIED");
  });

  it("creates a quote with line items and computes totals (Phase 3)", async () => {
    const quote = await trpc<{
      id: string;
      quoteNumber: string;
      subtotal: string;
      taxAmount: string;
      total: string;
    }>(
      "quotes.create",
      {
        contactId: state.contactId,
        // Link the lead so that accepting the quote auto-promotes it to WON.
        leadId: state.leadId,
        currency: "USD",
        items: [
          { description: "Workshop", qty: "2", unitPrice: "500", taxRate: "10" },
          { description: "Build", qty: "1", unitPrice: "2000", taxRate: "0" },
        ],
      },
      { cookie: state.cookie },
    );
    state.quoteId = quote.id;
    expect(quote.quoteNumber).toMatch(/^Q-\d{4}$/);
    // Subtotal = 2*500 + 2000 = 3000. Tax = 500*2*0.10 = 100. Total = 3100.
    expect(Number(quote.subtotal)).toBe(3000);
    expect(Number(quote.taxAmount)).toBe(100);
    expect(Number(quote.total)).toBe(3100);
  });

  it("sends the quote and accepts it anonymously, auto-creating an invoice (Phase 3)", async () => {
    const sent = await trpc<{ shareToken: string; status: string }>(
      "quotes.send",
      { id: state.quoteId! },
      { cookie: state.cookie },
    );
    expect(sent.status).toBe("SENT");
    state.quoteToken = sent.shareToken;

    // Anonymous (no cookie) public read
    const publicQuote = await trpcQuery<{ quoteNumber: string; total: string }>(
      "quotes.publicGet",
      { token: state.quoteToken },
    );
    expect(publicQuote.quoteNumber).toMatch(/^Q-/);

    // Anonymous accept → returns the new invoice id
    const accept = await trpc<{ quoteId: string; invoiceId: string | null }>(
      "quotes.publicAccept",
      { token: state.quoteToken },
    );
    expect(accept.invoiceId).toBeTruthy();
    state.invoiceId = accept.invoiceId!;
  });

  it("renders the quote PDF via signed share-token URL (Phase 3)", async () => {
    const pdfUrl = tenantUrl(
      `/api/pdf/quote/${state.quoteId}?token=${encodeURIComponent(state.quoteToken!)}`,
    );
    const r = await fetch(pdfUrl);
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe("application/pdf");
    const buf = Buffer.from(await r.arrayBuffer());
    expect(buf.length).toBeGreaterThan(1000);
    expect(buf.subarray(0, 4).toString()).toBe("%PDF");
  });

  it("verifies the auto-invoice + renders its PDF (Phase 3)", async () => {
    const inv = await trpcQuery<{
      invoiceNumber: string;
      status: string;
      total: string;
      quote: { quoteNumber: string };
    }>("invoices.get", { id: state.invoiceId! }, { cookie: state.cookie });
    expect(inv.invoiceNumber).toMatch(/^INV-\d{4}$/);
    expect(inv.status).toBe("SENT");
    expect(Number(inv.total)).toBe(3100);
    expect(inv.quote.quoteNumber).toMatch(/^Q-/);

    const r = await fetch(tenantUrl(`/api/pdf/invoice/${state.invoiceId}`), {
      headers: { cookie: state.cookie! },
    });
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe("application/pdf");
  });

  it("creates a project linked to the accepted quote (Phase 4)", async () => {
    const project = await trpc<{ id: string; name: string }>(
      "projects.create",
      {
        name: "Smoke Project",
        contactId: state.contactId,
        quoteId: state.quoteId,
        description: "Created by the smoke test",
      },
      { cookie: state.cookie },
    );
    state.projectId = project.id;
    expect(project.name).toBe("Smoke Project");
  });

  it("adds a milestone + a task (Phase 4)", async () => {
    const m = await trpc<{ id: string; status: string }>(
      "milestones.create",
      {
        projectId: state.projectId!,
        data: { title: "Discovery", dueDate: new Date("2026-12-31").toISOString() },
      },
      { cookie: state.cookie },
    );
    state.milestoneId = m.id;
    expect(m.status).toBe("PENDING");

    const task = await trpc<{ id: string; status: string }>(
      "tasks.create",
      {
        projectId: state.projectId!,
        data: { title: "Kickoff call", milestoneId: state.milestoneId },
      },
      { cookie: state.cookie },
    );
    expect(task.status).toBe("TODO");
  });

  it("stores a credential with no plaintext in the response (Phase 4)", async () => {
    const c = await trpc<{
      id: string;
      label: string;
      type: string;
    } & Record<string, unknown>>(
      "credentials.add",
      {
        projectId: state.projectId!,
        label: "API key",
        type: "api_key",
        value: "SMOKE_PLAINTEXT_SECRET_42",
      },
      { cookie: state.cookie },
    );
    state.credentialId = c.id;
    // Ensure the response shape doesn't accidentally leak the plaintext.
    const serialized = JSON.stringify(c);
    expect(serialized).not.toContain("SMOKE_PLAINTEXT_SECRET_42");
  });

  it("blocks credential reveal before 2FA enrollment (Phase 4 invariant)", async () => {
    await expect(
      trpc("credentials.reveal", { id: state.credentialId! }, { cookie: state.cookie }),
    ).rejects.toThrow(/enroll 2fa/i);
  });

  it("enrolls 2FA and confirms with a generated TOTP code (Phase 4)", async () => {
    const begin = await trpc<{ otpauthUrl: string; base32Secret: string }>(
      "twoFactor.begin",
      null,
      { cookie: state.cookie },
    );
    expect(begin.otpauthUrl).toMatch(/^otpauth:\/\/totp\//);
    state.totpSecret = begin.base32Secret;

    const totp = new OTPAuth.TOTP({
      algorithm: "SHA1",
      digits: 6,
      period: 30,
      secret: OTPAuth.Secret.fromBase32(state.totpSecret),
    });
    const code = totp.generate();

    const confirm = await trpc<{ ok: true }>(
      "twoFactor.confirm",
      { code },
      { cookie: state.cookie },
    );
    expect(confirm.ok).toBe(true);
  });

  it("reveals the credential with the plaintext after 2FA confirm (Phase 4)", async () => {
    const reveal = await trpc<{ value: string }>(
      "credentials.reveal",
      { id: state.credentialId! },
      { cookie: state.cookie },
    );
    expect(reveal.value).toBe("SMOKE_PLAINTEXT_SECRET_42");
  });

  it("writes a CredentialAccessLog row on reveal (Phase 4)", async () => {
    const logs = await trpcQuery<Array<{ user: { email: string }; accessedAt: string }>>(
      "credentials.accessLog",
      { id: state.credentialId! },
      { cookie: state.cookie },
    );
    expect(logs.length).toBeGreaterThanOrEqual(1);
    expect(logs[0]!.user.email).toBe(ADMIN_EMAIL);
  });

  it("returns analytics for the freshly-populated tenant (Phase 5)", async () => {
    // The quote-accept earlier marked the linked lead WON, so the funnel
    // should show >=1 lead and a non-zero win rate.
    const conv = await trpcQuery<{
      totalLeads: number;
      wonRate: number;
      stages: Array<{ stage: string; count: number }>;
    }>("analytics.conversion", { period: "MONTH" }, { cookie: state.cookie });
    expect(conv.totalLeads).toBeGreaterThanOrEqual(1);
    expect(conv.stages.find((s) => s.stage === "WON")?.count).toBeGreaterThanOrEqual(1);

    // Leaderboard should include the smoke admin with at least 1 win.
    const board = await trpcQuery<{ rows: Array<{ email: string; leadsWon: number }> }>(
      "analytics.leaderboard",
      { period: "MONTH" },
      { cookie: state.cookie },
    );
    const me = board.rows.find((r) => r.email === ADMIN_EMAIL);
    expect(me).toBeDefined();
    expect(me!.leadsWon).toBeGreaterThanOrEqual(1);
  });

  it("enforces cross-tenant isolation (Phase 0 invariant)", async () => {
    // Hit a route under a different host with our cookie. The middleware
    // resolves `acme.localhost` to its own company; our admin doesn't belong
    // there, so the tenant layout must 404.
    const r = await fetch("http://acme.localhost:3000/", {
      headers: { cookie: state.cookie! },
      redirect: "manual",
    });
    // The (app) layout calls notFound() → 404.
    expect(r.status).toBe(404);
  });
});
