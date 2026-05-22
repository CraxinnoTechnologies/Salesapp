// Compute the post-auth landing URL for a session: SuperAdmins go to admin.*,
// tenant users go to {their-company}.*, the rest fall back to apex marketing.

import "server-only";

import { db } from "@/lib/db";
import { Role } from "@prisma/client";

export type SessionUserLike = {
  id: string;
  companyId: string | null;
  roles: Role[];
};

export async function resolveLoginRedirect(
  user: SessionUserLike,
  opts: { protocol: string; port?: string | null } = { protocol: "http" },
): Promise<string> {
  const root = process.env.NEXT_PUBLIC_ROOT_DOMAIN ?? "localhost";
  const adminSubdomain = process.env.NEXT_PUBLIC_ADMIN_SUBDOMAIN ?? "admin";
  const portSuffix = opts.port ? `:${opts.port}` : "";

  if (user.roles.includes(Role.SUPER_ADMIN)) {
    return `${opts.protocol}://${adminSubdomain}.${root}${portSuffix}/`;
  }

  if (user.companyId) {
    const company = await db.$raw.company.findUnique({
      where: { id: user.companyId },
      select: { subdomain: true },
    });
    if (company) {
      return `${opts.protocol}://${company.subdomain}.${root}${portSuffix}/`;
    }
  }

  return `${opts.protocol}://${root}${portSuffix}/`;
}

export function tenantBaseUrl(
  subdomain: string,
  opts: { protocol: string; port?: string | null } = { protocol: "http" },
): string {
  const root = process.env.NEXT_PUBLIC_ROOT_DOMAIN ?? "localhost";
  const portSuffix = opts.port ? `:${opts.port}` : "";
  return `${opts.protocol}://${subdomain}.${root}${portSuffix}/`;
}
