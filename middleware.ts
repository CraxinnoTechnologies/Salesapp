// Subdomain routing. See sales-saas-spec.md §3.2.
//
//   yoursite.com                → marketing routes (top-level, no prefix)
//   admin.yoursite.com          → rewritten to /admin/*  (app/admin)
//   {company}.yoursite.com      → rewritten to /app/*    (app/app)
//
// The rewrite is internal: the URL bar still shows the original host and path.
// The resolved subdomain is forwarded to server code via `x-tenant-subdomain`.
// Layouts are the auth boundary; this middleware only classifies and rewrites.

import { NextResponse, type NextRequest } from "next/server";

import { parseHost, rootDomain } from "@/lib/tenant";

// Auth.js's session cookie is scoped to `.${NEXT_PUBLIC_ROOT_DOMAIN}` (see
// `cookieDomain` in lib/auth.ts) so it can follow a user across tenant
// subdomains after login. That means a browser will silently drop it if the
// credentials form is ever submitted from a host outside that domain family
// (bare `localhost`, `127.0.0.1`, or any other host `parseHost` falls back to
// "marketing" for) — the sign-in "succeeds" server-side but no session
// persists, and the user bounces right back to /login with no error. Bounce
// these two auth-form routes onto the canonical root domain before they
// render, so the cookie the form eventually sets is always usable.
const AUTH_FORM_PATHS = new Set<string>(["/login", "/signup"]);

const PASSTHROUGH_PREFIXES = [
  "/api/",
  "/_next/",
  "/favicon",
  "/robots.txt",
  "/sitemap",
  // Accept-invite is intentionally public AND host-agnostic: a tenant admin
  // copies the link, the invitee clicks it on any subdomain we own, and the
  // page itself looks up the invitation's home tenant.
  "/accept-invite/",
  // Public quote and invoice share-token pages — also host-agnostic so the
  // share link works whether the contact opens it on apex or any subdomain.
  "/q/",
  "/i/",
  // App-store intake forms clients fill via a shared link.
  "/intake/",
  // Help center is public and identical across hosts.
  "/help/",
];

// Exact paths that should render the marketing variant no matter which host
// they're requested from. Lets users arrive at e.g. `testco.localhost/login`
// from a bookmark and still see a working form. The login server action then
// redirects them to their tenant subdomain based on role.
const PASSTHROUGH_EXACT = new Set<string>([
  "/login",
  "/signup",
  "/pricing",
  "/features",
  "/help",
]);

export const config = {
  // Match everything except Next internals. The runtime PASSTHROUGH list below
  // handles static-asset-like paths so tRPC URLs with dots in their last
  // segment (e.g. /api/trpc/team.invite) still reach the middleware and get
  // their x-tenant-subdomain header set.
  matcher: ["/((?!_next/static|_next/image|favicon\\.ico).*)"],
};

export default function middleware(req: NextRequest): NextResponse {
  const { pathname, search } = req.nextUrl;
  const host = req.headers.get("host");
  const parsed = parseHost(host);

  if (AUTH_FORM_PATHS.has(pathname) && parsed.kind === "marketing") {
    const hostname = host?.split(":")[0]?.toLowerCase();
    const root = rootDomain();
    if (hostname && hostname !== root && hostname !== `www.${root}`) {
      const protocol = req.headers.get("x-forwarded-proto") ?? req.nextUrl.protocol.replace(":", "");
      const port = host?.includes(":") ? `:${host.split(":")[1]}` : "";
      const redirectUrl = new URL(`${pathname}${search}`, `${protocol}://${root}${port}`);
      return NextResponse.redirect(redirectUrl, 307);
    }
  }

  // Passthrough paths skip the route-group rewrite, but still need the tenant
  // header forwarded so /api/trpc and other handlers can resolve the workspace.
  const isPassthrough =
    PASSTHROUGH_PREFIXES.some((p) => pathname.startsWith(p)) ||
    PASSTHROUGH_EXACT.has(pathname);
  if (isPassthrough) {
    const headers = new Headers(req.headers);
    headers.set("x-pathname", pathname);
    if (parsed.kind === "tenant") {
      headers.set("x-tenant-subdomain", parsed.subdomain);
    } else {
      headers.delete("x-tenant-subdomain");
    }
    return NextResponse.next({ request: { headers } });
  }

  const url = req.nextUrl.clone();
  const requestHeaders = new Headers(req.headers);
  // The original (pre-rewrite) path, so layouts can branch on the page being
  // rendered — e.g. the tenant layout exempts /settings/billing from the
  // subscription lock so CompanyAdmin can fix billing.
  requestHeaders.set("x-pathname", pathname);

  switch (parsed.kind) {
    case "marketing":
      // No rewrite needed — marketing routes live at top level.
      requestHeaders.delete("x-tenant-subdomain");
      return NextResponse.next({ request: { headers: requestHeaders } });

    case "admin":
      url.pathname = pathname === "/" ? "/admin" : `/admin${pathname}`;
      requestHeaders.delete("x-tenant-subdomain");
      break;

    case "tenant":
      url.pathname = pathname === "/" ? "/app" : `/app${pathname}`;
      requestHeaders.set("x-tenant-subdomain", parsed.subdomain);
      break;

    case "reserved":
      // Reserved subdomains: never valid tenants — render the marketing 404.
      url.pathname = "/not-found-tenant";
      requestHeaders.delete("x-tenant-subdomain");
      break;
  }

  url.search = search;
  return NextResponse.rewrite(url, { request: { headers: requestHeaders } });
}
