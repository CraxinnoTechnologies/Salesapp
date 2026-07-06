"use client";

import { useActionState, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useSuccessToast } from "@/components/toast-listener";
import { Role } from "@prisma/client";
import { inviteAction, type InviteState } from "./actions";

const ROLE_OPTIONS: { value: Role; label: string; description: string }[] = [
  { value: Role.COMPANY_ADMIN, label: "Company Admin", description: "Full access" },
  { value: Role.MANAGER, label: "Manager", description: "Full visibility, no billing" },
  { value: Role.SALES_REP, label: "Sales Rep", description: "Own leads + quotes" },
  { value: Role.TEAM_MEMBER, label: "Team Member", description: "Assigned projects only" },
  { value: Role.CLIENT, label: "Client", description: "Read-only portal" },
];

export function InviteForm({ rootDomain, subdomain }: { rootDomain: string; subdomain: string }) {
  const [state, formAction, pending] = useActionState<InviteState, FormData>(inviteAction, null);
  const [copied, setCopied] = useState(false);
  useSuccessToast(state?.invite ?? null, "Invitation created — copy the link below");

  const inviteUrl = state?.invite
    ? `${typeof window !== "undefined" ? window.location.protocol : "http:"}//${subdomain}.${rootDomain}${typeof window !== "undefined" && window.location.port ? `:${window.location.port}` : ""}/accept-invite/${state.invite.token}`
    : null;

  return (
    <form action={formAction} className="flex max-w-xl flex-col gap-4 rounded-lg border p-6">
      <div className="grid grid-cols-2 gap-4">
        <div className="flex flex-col gap-2">
          <Label htmlFor="email">Email</Label>
          <Input id="email" name="email" type="email" required />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="name">Name (optional)</Label>
          <Input id="name" name="name" />
        </div>
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="text-sm font-medium">Roles</legend>
        {ROLE_OPTIONS.map((r) => (
          <label key={r.value} className="flex items-start gap-2 text-sm">
            <input type="checkbox" name={`role_${r.value}`} className="mt-1" />
            <span>
              <span className="font-medium">{r.label}</span>
              <span className="text-muted-foreground"> · {r.description}</span>
            </span>
          </label>
        ))}
      </fieldset>

      {state?.error ? (
        <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {state.error}
        </p>
      ) : null}

      {state?.invite && inviteUrl ? (
        <div className="flex flex-col gap-2 rounded-md border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">
          <p className="font-medium">Invite created for {state.invite.email}</p>
          <p className="text-muted-foreground">
            Email delivery lands in Phase 3 — copy this link and send it to them:
          </p>
          <div className="flex items-center gap-2">
            <code className="flex-1 overflow-x-auto whitespace-nowrap rounded bg-background px-2 py-1 text-xs">
              {inviteUrl}
            </code>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={async () => {
                await navigator.clipboard.writeText(inviteUrl);
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              }}
            >
              {copied ? "Copied" : "Copy"}
            </Button>
          </div>
        </div>
      ) : null}

      <Button type="submit" disabled={pending}>
        {pending ? "Sending…" : "Send invite"}
      </Button>
    </form>
  );
}
