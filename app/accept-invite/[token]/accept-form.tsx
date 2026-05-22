"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { acceptInviteAction, type AcceptState } from "./actions";

export function AcceptForm({
  token,
  email,
  suggestedName,
}: {
  token: string;
  email: string;
  suggestedName: string | null;
}): React.ReactElement {
  const action = acceptInviteAction.bind(null, token);
  const [state, formAction, pending] = useActionState<AcceptState, FormData>(action, null);

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor="email">Email</Label>
        <Input id="email" value={email} readOnly disabled />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="name">Your name</Label>
        <Input id="name" name="name" defaultValue={suggestedName ?? ""} required />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="password">Choose a password</Label>
        <Input id="password" name="password" type="password" minLength={10} required />
        <p className="text-xs text-muted-foreground">At least 10 characters.</p>
      </div>
      {state?.error ? (
        <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {state.error}
        </p>
      ) : null}
      <Button type="submit" disabled={pending}>
        {pending ? "Setting up your account…" : "Accept invitation"}
      </Button>
    </form>
  );
}
