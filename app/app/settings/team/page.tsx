import { notFound } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { auth } from "@/lib/auth";
import { resolveTenantFromRequest } from "@/lib/tenant-resolve";
import { getServerCaller } from "@/lib/trpc-caller";
import { Role } from "@prisma/client";

import { InviteForm } from "./invite-form";
import { revokeInviteAction } from "./actions";

export const dynamic = "force-dynamic";

export default async function TeamSettingsPage(): Promise<React.ReactElement> {
  const [session, tenant, trpc] = await Promise.all([
    auth(),
    resolveTenantFromRequest(),
    getServerCaller(),
  ]);
  if (!session?.user || !tenant) notFound();
  if (!session.user.roles.includes(Role.COMPANY_ADMIN)) notFound();

  const { users, invitations } = await trpc.team.list();
  const rootDomain = process.env.NEXT_PUBLIC_ROOT_DOMAIN ?? "localhost";

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Team</h1>
        <p className="text-sm text-muted-foreground">
          Invite teammates, assign roles, and manage who can do what.
        </p>
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          Invite a teammate
        </h2>
        <InviteForm rootDomain={rootDomain} subdomain={tenant.subdomain} />
      </section>

      {invitations.length > 0 ? (
        <section className="flex flex-col gap-3">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            Pending invitations ({invitations.length})
          </h2>
          <Card>
            <CardContent className="p-0">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 text-left text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 font-medium">Email</th>
                    <th className="px-4 py-3 font-medium">Roles</th>
                    <th className="px-4 py-3 font-medium">Invited by</th>
                    <th className="px-4 py-3 font-medium">Expires</th>
                    <th className="px-4 py-3 font-medium" />
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {invitations.map((inv) => (
                    <tr key={inv.id}>
                      <td className="px-4 py-3 font-mono text-xs">{inv.email}</td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        {inv.roles.join(", ")}
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        {inv.invitedBy.name}
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        {inv.expiresAt.toLocaleDateString()}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <form
                          action={async () => {
                            "use server";
                            await revokeInviteAction(inv.id);
                          }}
                        >
                          <Button size="sm" variant="ghost" type="submit">
                            Revoke
                          </Button>
                        </form>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </section>
      ) : null}

      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          Members ({users.length})
        </h2>
        <Card>
          <CardContent className="p-0">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">Name</th>
                  <th className="px-4 py-3 font-medium">Email</th>
                  <th className="px-4 py-3 font-medium">Roles</th>
                  <th className="px-4 py-3 font-medium">Joined</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="px-4 py-3">{u.name}</td>
                    <td className="px-4 py-3 font-mono text-xs">{u.email}</td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      {u.roles.join(", ")}
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      {u.createdAt.toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
