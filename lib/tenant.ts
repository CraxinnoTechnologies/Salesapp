// Pure subdomain parsing. No Prisma import — this file runs in the Edge
// middleware. For DB-backed tenant lookup, use `lib/tenant-resolve.ts`.

export const RESERVED_SUBDOMAINS = new Set<string>([
  "www",
  "app",
  "admin",
  "api",
  "auth",
  "mail",
  "static",
  "assets",
]);

export type SubdomainKind =
  | { kind: "marketing" }
  | { kind: "admin" }
  | { kind: "tenant"; subdomain: string }
  | { kind: "reserved"; subdomain: string };

export function rootDomain(): string {
  const value = process.env.NEXT_PUBLIC_ROOT_DOMAIN;
  if (!value) {
    throw new Error("NEXT_PUBLIC_ROOT_DOMAIN is not set");
  }
  return value.toLowerCase();
}

export function adminSubdomain(): string {
  return (process.env.NEXT_PUBLIC_ADMIN_SUBDOMAIN ?? "admin").toLowerCase();
}

// Parse the request Host into a categorised subdomain. `localhost` is treated
// as marketing — local development uses `*.localhost` to exercise tenant
// routing (e.g. `acme.localhost:3000`).
export function parseHost(host: string | null | undefined): SubdomainKind {
  if (!host) return { kind: "marketing" };

  const hostname = host.split(":")[0]!.toLowerCase();
  const root = rootDomain();
  const admin = adminSubdomain();

  if (hostname === root || hostname === `www.${root}`) {
    return { kind: "marketing" };
  }

  if (hostname === "localhost" || hostname === "127.0.0.1") {
    return { kind: "marketing" };
  }

  let subdomain: string | null = null;

  if (hostname.endsWith(`.${root}`)) {
    subdomain = hostname.slice(0, -1 * (root.length + 1));
  } else if (hostname.endsWith(".localhost")) {
    subdomain = hostname.slice(0, -1 * ".localhost".length);
  }

  if (!subdomain) return { kind: "marketing" };

  // Strip any nested sub-subdomains: only the first label is the tenant slug.
  subdomain = subdomain.split(".").pop()!;

  if (subdomain === admin) return { kind: "admin" };
  if (RESERVED_SUBDOMAINS.has(subdomain)) {
    return { kind: "reserved", subdomain };
  }
  return { kind: "tenant", subdomain };
}

export function isValidTenantSubdomain(subdomain: string): boolean {
  if (RESERVED_SUBDOMAINS.has(subdomain)) return false;
  // RFC 1035-ish: 1–63 chars, lowercase alphanumeric + hyphen, no leading/trailing hyphen.
  return /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(subdomain);
}
