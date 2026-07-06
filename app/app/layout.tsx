import { headers } from "next/headers";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense, type ReactNode } from "react";

import { AppShell } from "@/components/layout/site-shell";
import { SubscriptionBanner } from "@/components/layout/subscription-banner";
import { ToastListener } from "@/components/toast-listener";
import { auth } from "@/lib/auth";
import { resolveTenantFromRequest } from "@/lib/tenant-resolve";
import { computeAccessState, isAppAccessAllowed } from "@/server/services/billing";
import { CompanyStatus, Role } from "@prisma/client";

const tenantLinks = [
  { href: "/", label: "Dashboard" },
  { href: "/leads", label: "Leads" },
  { href: "/contacts", label: "Contacts" },
  { href: "/quotes", label: "Quotes" },
  { href: "/invoices", label: "Invoices" },
  { href: "/projects", label: "Projects" },
  { href: "/analytics", label: "Analytics" },
  { href: "/settings", label: "Settings" },
];

export default async function TenantAppLayout({
  children,
}: {
  children: ReactNode;
}): Promise<React.ReactElement> {
  // Resolve tenant and session in parallel — they're independent. The tenant
  // call hits a cached Postgres row (see lib/tenant-resolve.ts); auth() is a
  // pure JWT decode. Together this drops the layout's pre-page work to a
  // single round-trip on cache miss and near-zero on cache hit.
  const [tenant, session] = await Promise.all([resolveTenantFromRequest(), auth()]);
  if (!tenant) {
    notFound();
  }
  if (!session?.user) {
    redirect("/login");
  }

  const isSuper = session.user.roles.includes(Role.SUPER_ADMIN);
  if (!isSuper && session.user.companyId !== tenant.companyId) {
    notFound();
  }

  // Company-level suspension by SuperAdmin overrides all other state. The
  // status + subscription now come from the cached tenant resolve, so no
  // additional DB query here.
  const companySuspended =
    tenant.status === CompanyStatus.SUSPENDED || tenant.status === CompanyStatus.CANCELLED;
  const access = companySuspended
    ? ({ kind: "blocked", reason: "suspended" } as const)
    : computeAccessState({
        status: tenant.subscription?.status ?? null,
        trialEndsAt: tenant.subscription?.trialEndsAt ?? null,
        currentPeriodEnd: tenant.subscription?.currentPeriodEnd ?? null,
      });

  const isCompanyAdmin = session.user.roles.includes(Role.COMPANY_ADMIN);

  // Decide what to render based on access state. The billing settings page is
  // always allowed for CompanyAdmin so they can add a payment method even when
  // the rest of the app is locked.
  const path = (await headers()).get("x-pathname") ?? "";
  const isBillingPage = path.startsWith("/settings/billing");
  const blocked = !isAppAccessAllowed(access) && !(isCompanyAdmin && isBillingPage);

  return (
    <AppShell brand={tenant.name} subtitle={tenant.subdomain} links={tenantLinks}>
      <SubscriptionBanner state={access} isCompanyAdmin={isCompanyAdmin} />
      {/* Turns ?toast= params from post-mutation redirects into toasts. */}
      <Suspense fallback={null}>
        <ToastListener />
      </Suspense>
      {blocked ? <BlockedScreen isCompanyAdmin={isCompanyAdmin} /> : children}
    </AppShell>
  );
}

function BlockedScreen({ isCompanyAdmin }: { isCompanyAdmin: boolean }): React.ReactElement {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-4 py-24 text-center">
      <h2 className="text-xl font-semibold tracking-tight">Workspace locked</h2>
      <p className="text-sm text-muted-foreground">
        {isCompanyAdmin
          ? "Add a payment method to restore access for your team."
          : "Your CompanyAdmin needs to add a payment method. Drop them a line."}
      </p>
      {isCompanyAdmin ? (
        <Link
          href="/settings/billing"
          className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
        >
          Go to billing
        </Link>
      ) : null}
    </div>
  );
}
