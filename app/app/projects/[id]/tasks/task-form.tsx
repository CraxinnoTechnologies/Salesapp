"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { useSuccessToast } from "@/components/toast-listener";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { createTaskAction, type TaskActionState } from "./actions";

export function TaskForm({
  projectId,
  members,
  milestones,
}: {
  projectId: string;
  members: { id: string; label: string }[];
  milestones: { id: string; title: string }[];
}): React.ReactElement {
  const action = createTaskAction.bind(null, projectId);
  const [state, formAction, pending] = useActionState<TaskActionState, FormData>(action, null);
  useSuccessToast(state?.ok ? state : null, "Task created");

  const inputCls =
    "h-9 rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring";

  return (
    <form action={formAction} className="flex flex-col gap-3 rounded-md border p-4">
      <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
        Add task
      </h3>
      <div className="flex flex-col gap-2">
        <Label htmlFor="title">Title</Label>
        <Input id="title" name="title" required />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-2">
          <Label htmlFor="assigneeId">Assignee</Label>
          <select id="assigneeId" name="assigneeId" className={inputCls}>
            <option value="">Unassigned</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="milestoneId">Milestone</Label>
          <select id="milestoneId" name="milestoneId" className={inputCls}>
            <option value="">—</option>
            {milestones.map((m) => (
              <option key={m.id} value={m.id}>
                {m.title}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="dueDate">Due date</Label>
        <Input id="dueDate" name="dueDate" type="date" />
      </div>
      {state?.error ? (
        <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {state.error}
        </p>
      ) : null}
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? "Adding…" : "Add task"}
        </Button>
      </div>
    </form>
  );
}
