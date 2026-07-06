import { notFound, redirect } from "next/navigation";

import { Button } from "@/components/ui/button";
import { auth } from "@/lib/auth";
import { getServerCaller } from "@/lib/trpc-caller";

import { EnrollFlow } from "./enroll-flow";
import { disable2FAAction } from "./actions";

export const dynamic = "force-dynamic";

export default async function SecuritySettingsPage(): Promise<React.ReactElement> {
  const [session, trpc] = await Promise.all([auth(), getServerCaller()]);
  if (!session?.user) redirect("/login");

  const status = await trpc.twoFactor.status();
  if (!status) notFound();

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Security</h1>
        <p className="text-sm text-muted-foreground">
          Two-factor authentication is required before you can view project credentials.
        </p>
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          Two-factor authentication
        </h2>

        {status.enabled ? (
          <div className="flex items-center justify-between rounded-md border border-emerald-500/30 bg-emerald-500/5 p-4 text-sm">
            <div>
              <p className="font-medium">2FA is on.</p>
              <p className="text-muted-foreground">
                Last verified:{" "}
                {status.grantedAt ? status.grantedAt.toLocaleString() : "never"}
              </p>
            </div>
            <form
              action={async () => {
                "use server";
                await disable2FAAction();
              }}
            >
              <Button variant="outline" type="submit">
                Disable
              </Button>
            </form>
          </div>
        ) : (
          <EnrollFlow />
        )}
      </section>

      <section className="flex flex-col gap-2 text-sm text-muted-foreground">
        <h2 className="text-sm font-semibold uppercase tracking-wide">Password</h2>
        <p>Password reset flow lands in Phase 6 polish. For now, ask an admin to reset for you.</p>
      </section>
    </div>
  );
}
