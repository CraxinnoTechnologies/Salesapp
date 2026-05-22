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

import { parseHost } from "@/lib/tenant";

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

  // Passthrough paths skip the route-group rewrite, but still need the tenant
  // header forwarded so /api/trpc and other handlers can resolve the workspace.
  const isPassthrough =
    PASSTHROUGH_PREFIXES.some((p) => pathname.startsWith(p)) ||
    PASSTHROUGH_EXACT.has(pathname);
  if (isPassthrough) {
    const headers = new Headers(req.headers);
    if (parsed.kind === "tenant") {
      headers.set("x-tenant-subdomain", parsed.subdomain);
    } else {
      headers.delete("x-tenant-subdomain");
    }
    return NextResponse.next({ request: { headers } });
  }

  const url = req.nextUrl.clone();
  const requestHeaders = new Headers(req.headers);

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
