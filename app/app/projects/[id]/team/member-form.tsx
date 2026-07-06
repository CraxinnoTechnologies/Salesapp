"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { useSuccessToast } from "@/components/toast-listener";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { addMemberAction, type TeamActionState } from "./actions";

export function MemberForm({
  projectId,
  members,
}: {
  projectId: string;
  members: { id: string; label: string }[];
}): React.ReactElement {
  const action = addMemberAction.bind(null, projectId);
  const [state, formAction, pending] = useActionState<TeamActionState, FormData>(action, null);
  useSuccessToast(state?.ok ? state : null, "Member added");

  const inputCls =
    "h-9 rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring";

  return (
    <form action={formAction} className="flex flex-col gap-3 rounded-md border p-4">
      <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
        Add team member
      </h3>
      <div className="flex flex-col gap-2">
        <Label htmlFor="userId">Member</Label>
        <select id="userId" name="userId" className={inputCls} required>
          <option value="">—</option>
          {members.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="role">Role (optional)</Label>
        <Input id="role" name="role" placeholder="e.g. Lead, Developer, Designer" />
      </div>
      {state?.error ? (
        <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {state.error}
        </p>
      ) : null}
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? "Adding…" : "Add"}
        </Button>
      </div>
    </form>
  );
}
