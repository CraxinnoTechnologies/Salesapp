"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { useSuccessToast } from "@/components/toast-listener";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  createMilestoneAction,
  type MilestoneState,
} from "./actions";

export function MilestoneForm({ projectId }: { projectId: string }): React.ReactElement {
  const action = createMilestoneAction.bind(null, projectId);
  const [state, formAction, pending] = useActionState<MilestoneState, FormData>(action, null);
  useSuccessToast(state?.ok ? state : null, "Milestone created");

  return (
    <form action={formAction} className="flex flex-col gap-3 rounded-md border p-4">
      <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
        Add milestone
      </h3>
      <div className="flex flex-col gap-2">
        <Label htmlFor="title">Title</Label>
        <Input id="title" name="title" required />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-2">
          <Label htmlFor="dueDate">Due date</Label>
          <Input id="dueDate" name="dueDate" type="date" />
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="description">Description</Label>
        <textarea
          id="description"
          name="description"
          rows={2}
          className="rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm"
        />
      </div>
      {state?.error ? (
        <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {state.error}
        </p>
      ) : null}
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? "Adding…" : "Add milestone"}
        </Button>
      </div>
    </form>
  );
}
