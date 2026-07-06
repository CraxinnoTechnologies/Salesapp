"use client";

import { useActionState, useRef } from "react";

import { Button } from "@/components/ui/button";
import { useSuccessToast } from "@/components/toast-listener";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { createProjectUpdateAction, type UpdateState } from "./actions";

export function ProjectUpdateForm({ projectId }: { projectId: string }): React.ReactElement {
  const action = createProjectUpdateAction.bind(null, projectId);
  const [state, formAction, pending] = useActionState<UpdateState, FormData>(action, null);
  const formRef = useRef<HTMLFormElement>(null);
  useSuccessToast(state?.ok ? state : null, "Update posted");
  if (state?.ok && formRef.current) formRef.current.reset();

  return (
    <form ref={formRef} action={formAction} className="flex flex-col gap-3 rounded-md border p-4">
      <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
        Post an update
      </h3>
      <div className="flex flex-col gap-2">
        <Label htmlFor="title">Title</Label>
        <Input id="title" name="title" required />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="body">Body</Label>
        <textarea
          id="body"
          name="body"
          rows={4}
          required
          className="rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm"
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="update-url">
          Link <span className="text-xs font-normal text-muted-foreground">optional</span>
        </Label>
        <Input id="update-url" name="url" placeholder="https://…" className="font-mono text-xs" />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="update-file">
          File <span className="text-xs font-normal text-muted-foreground">optional, ≤20 MB</span>
        </Label>
        <input
          id="update-file"
          type="file"
          name="file"
          className="text-sm text-muted-foreground file:mr-3 file:rounded-md file:border file:border-input file:bg-transparent file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-foreground hover:file:bg-muted"
        />
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="visibleToClient" />
        <span>Visible to client</span>
      </label>
      {state?.error ? (
        <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {state.error}
        </p>
      ) : null}
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? "Posting…" : "Post update"}
        </Button>
      </div>
    </form>
  );
}
