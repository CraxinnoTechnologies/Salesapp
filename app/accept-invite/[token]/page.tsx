import { TRPCError } from "@trpc/server";

import { getServerCaller } from "@/lib/trpc-caller";
import { AcceptForm } from "./accept-form";

export const dynamic = "force-dynamic";

export default async function AcceptInvitePage({
  params,
}: {
  params: Promise<{ token: string }>;
}): Promise<React.ReactElement> {
  const { token } = await params;
  const trpc = await getServerCaller();

  try {
    const invite = await trpc.invitations.preview({ token });
    return (
      <section className="mx-auto flex w-full max-w-md flex-col gap-6 px-6 py-24">
        <div className="flex flex-col gap-2">
          <h1 className="text-2xl font-semibold tracking-tight">
            Join {invite.company.name}
          </h1>
          <p className="text-sm text-muted-foreground">
            Invited by {invite.invitedBy.name} as {invite.roles.join(", ")}.
          </p>
        </div>
        <AcceptForm token={token} email={invite.email} suggestedName={invite.name} />
      </section>
    );
  } catch (err) {
    const message =
      err instanceof TRPCError
        ? err.message
        : "Invitation link is invalid or expired.";
    return (
      <section className="mx-auto flex w-full max-w-md flex-col gap-4 px-6 py-24 text-center">
        <h1 className="text-2xl font-semibold tracking-tight">Invitation unavailable</h1>
        <p className="text-sm text-muted-foreground">{message}</p>
        <p className="text-xs text-muted-foreground">
          Ask the person who invited you to issue a fresh one.
        </p>
      </section>
    );
  }
}
