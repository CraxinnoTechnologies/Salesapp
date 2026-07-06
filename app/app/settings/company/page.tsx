import { ExternalLink } from "lucide-react";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { tenantBaseUrl } from "@/lib/redirects";
import { resolveTenantFromRequest } from "@/lib/tenant-resolve";
import { Role } from "@prisma/client";

export const dynamic = "force-dynamic";

export default async function CompanySettingsPage(): Promise<React.ReactElement> {
  const [session, tenant, h] = await Promise.all([auth(), resolveTenantFromRequest(), headers()]);
  if (!session?.user || !tenant) notFound();

  const isAdmin =
    session.user.roles.includes(Role.COMPANY_ADMIN) ||
    session.user.roles.includes(Role.SUPER_ADMIN);
  if (!isAdmin) {
    return (
      <div className="flex flex-col gap-2 py-12 text-center">
        <h1 className="text-xl font-semibold tracking-tight">Company</h1>
        <p className="text-sm text-muted-foreground">
          Only your CompanyAdmin can view company settings.
        </p>
      </div>
    );
  }

  const company = await db.$raw.company.findUnique({
    where: { id: tenant.companyId },
    select: {
      name: true,
      subdomain: true,
      country: true,
      gstin: true,
      defaultCurrency: true,
      createdAt: true,
      _count: {
        select: { users: true, contacts: true, leads: true, quotes: true, invoices: true, projects: true },
      },
    },
  });
  if (!company) notFound();

  // Absolute URLs from the current request's protocol/port so they're correct
  // in local dev (lvh.me:3000) and production alike.
  const host = h.get("host") ?? "localhost:3000";
  const port = host.includes(":") ? host.split(":")[1]! : null;
  const protocol = h.get("x-forwarded-proto") ?? "http";
  const workspaceUrl = tenantBaseUrl(company.subdomain, { protocol, port });
  const urls = [
    { label: "Workspace", href: workspaceUrl },
    { label: "Login", href: `${workspaceUrl}login` },
    { label: "Client portal", href: `${workspaceUrl}client` },
  ];

  const usage = [
    { label: "Members", value: company._count.users },
    { label: "Contacts", value: company._count.contacts },
    { label: "Leads", value: company._count.leads },
    { label: "Quotes", value: company._count.quotes },
    { label: "Invoices", value: company._count.invoices },
    { label: "Projects", value: company._count.projects },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Company</h1>
        <p className="text-sm text-muted-foreground">
          Your workspace details and URLs. Branding and editable business details land in Phase 3.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        {usage.map((u) => (
          <Card key={u.label}>
            <CardContent className="p-4">
              <p className="text-xs uppercase text-muted-foreground">{u.label}</p>
              <p className="text-2xl font-semibold tabular-nums">{u.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Workspace URLs</CardTitle>
            <CardDescription>
              Share these with your team and clients — logins land on the right workspace
              automatically.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {urls.map((u) => (
              <p key={u.label} className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">{u.label}</span>
                <a
                  href={u.href}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-mono text-xs underline-offset-4 hover:underline"
                >
                  {u.href.replace(/^https?:\/\//, "")}
                  <ExternalLink className="size-3" aria-hidden />
                </a>
              </p>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Business details</CardTitle>
            <CardDescription>Used on quotes and invoices.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-1 text-sm text-muted-foreground">
            <p>
              Name: <span className="text-foreground">{company.name}</span>
            </p>
            <p>
              Subdomain: <span className="font-mono text-foreground">{company.subdomain}</span>
            </p>
            <p>
              Country: <span className="text-foreground">{company.country ?? "—"}</span>
            </p>
            <p>
              GSTIN: <span className="text-foreground">{company.gstin ?? "—"}</span>
            </p>
            <p>
              Default currency:{" "}
              <span className="text-foreground">{company.defaultCurrency}</span>
            </p>
            <p>
              Created:{" "}
              <span className="text-foreground">{company.createdAt.toLocaleDateString()}</span>
            </p>
            <p className="pt-2">
              Subscription and payment details live in{" "}
              <Link href="/settings/billing" className="text-foreground underline-offset-4 hover:underline">
                Billing
              </Link>
              .
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
