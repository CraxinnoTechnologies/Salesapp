import Link from "next/link";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getServerCaller } from "@/lib/trpc-caller";

import { ProfileForm } from "./profile-form";

export const dynamic = "force-dynamic";

export default async function ProfileSettingsPage(): Promise<React.ReactElement> {
  const trpc = await getServerCaller();
  const profile = await trpc.profile.me();

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Profile</h1>
        <p className="text-sm text-muted-foreground">Your name and account details.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Details</CardTitle>
        </CardHeader>
        <CardContent>
          <ProfileForm initialName={profile.name} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Account</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 text-sm">
          <InfoRow label="Email" value={profile.email} />
          <InfoRow label="Roles" value={profile.roles.join(", ")} />
          {profile.company ? (
            <InfoRow
              label="Workspace"
              value={`${profile.company.name} (${profile.company.subdomain})`}
            />
          ) : null}
          <InfoRow
            label="Two-factor"
            value={profile.twoFactorEnabled ? "Enabled" : "Not enrolled"}
          />
          <InfoRow label="Member since" value={profile.createdAt.toLocaleDateString()} />
          <p className="pt-1 text-xs text-muted-foreground">
            Password and two-factor settings live under{" "}
            <Link href="/settings/security" className="underline-offset-4 hover:underline">
              Security
            </Link>
            .
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value: string }): React.ReactElement {
  return (
    <div className="flex items-center justify-between gap-4 border-b pb-3 last:border-b-0 last:pb-0">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right font-medium">{value}</span>
    </div>
  );
}
