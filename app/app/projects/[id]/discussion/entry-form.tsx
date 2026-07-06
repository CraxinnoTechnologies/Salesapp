"use client";

import { useActionState, useRef } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useSuccessToast } from "@/components/toast-listener";

import { addDiscussionEntryAction, type DiscussionActionState } from "./actions";

export function EntryForm({ projectId }: { projectId: string }): React.ReactElement {
  const action = addDiscussionEntryAction.bind(null, projectId);
  const [state, formAction, pending] = useActionState<DiscussionActionState, FormData>(
    action,
    null,
  );
  const formRef = useRef<HTMLFormElement>(null);
  useSuccessToast(state?.ok ? state : null, "Added to the discussion");
  if (state?.ok && formRef.current) formRef.current.reset();

  return (
    <form ref={formRef} action={formAction} className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="disc-body">Note</Label>
        <textarea
          id="disc-body"
          name="body"
          rows={3}
          required
          placeholder="Call summary, client decision, context worth keeping…"
          className="rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm"
        />
      </div>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="disc-url">
            Link <span className="text-xs font-normal text-muted-foreground">optional</span>
          </Label>
          <Input id="disc-url" name="url" placeholder="https://…" className="font-mono text-xs" />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="disc-file">
            File <span className="text-xs font-normal text-muted-foreground">optional, ≤20 MB</span>
          </Label>
          <input
            id="disc-file"
            type="file"
            name="file"
            className="text-sm text-muted-foreground file:mr-3 file:rounded-md file:border file:border-input file:bg-transparent file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-foreground hover:file:bg-muted"
          />
        </div>
      </div>
      {state?.error ? <p className="text-sm text-destructive">{state.error}</p> : null}
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? "Posting…" : "Post to discussion"}
        </Button>
      </div>
    </form>
  );
}
