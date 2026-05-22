import Link from "next/link";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { auth } from "@/lib/auth";
import { Role } from "@prisma/client";

export const dynamic = "force-dynamic";

export default async function SettingsIndexPage(): Promise<React.ReactElement> {
  const session = await auth();
  const isAdmin = session?.user.roles.includes(Role.COMPANY_ADMIN) ?? false;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
        <p className="text-sm text-muted-foreground">
          Profile, security, team, and billing.
        </p>
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <SettingsTile href="/settings/profile" title="Profile" description="Your name, email, and avatar." />
        <SettingsTile href="/settings/security" title="Security" description="Password and two-factor (Phase 4)." />
        {isAdmin ? (
          <>
            <SettingsTile href="/settings/team" title="Team" description="Invite, assign roles, manage members." />
            <SettingsTile href="/settings/billing" title="Billing" description="Subscription and invoices." />
            <SettingsTile
              href="/settings/company"
              title="Company"
              description="Branding, business details, defaults. (Phase 3)"
            />
          </>
        ) : null}
      </div>
    </div>
  );
}

function SettingsTile({
  href,
  title,
  description,
}: {
  href: string;
  title: string;
  description: string;
}) {
  return (
    <Link href={href} className="block transition-colors hover:bg-muted/30">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        <CardContent className="pb-6 text-xs text-muted-foreground">Configure →</CardContent>
      </Card>
    </Link>
  );
}
