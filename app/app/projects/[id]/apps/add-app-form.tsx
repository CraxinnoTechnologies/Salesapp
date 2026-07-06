"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { useSuccessToast } from "@/components/toast-listener";
import { Input } from "@/components/ui/input";

import { createAppAction, type AppActionState } from "./actions";

export function AddAppForm({ projectId }: { projectId: string }): React.ReactElement {
  const action = createAppAction.bind(null, projectId);
  const [state, formAction, pending] = useActionState<AppActionState, FormData>(action, null);
  useSuccessToast(state?.ok ? state : null, "App added — share the client link");

  return (
    <form action={formAction} className="flex flex-wrap items-end gap-2">
      <div className="flex min-w-56 flex-1 flex-col gap-1.5">
        <label htmlFor="app-name" className="text-sm font-medium">
          App name
        </label>
        <Input id="app-name" name="name" placeholder="e.g. Liberty Bagels — iOS" required />
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="app-platform" className="text-sm font-medium">
          Platform
        </label>
        <select
          id="app-platform"
          name="platform"
          className="h-9 rounded-md border border-input bg-transparent px-3 py-1 text-sm"
          defaultValue="IOS"
        >
          <option value="IOS">iOS — App Store</option>
          <option value="ANDROID">Android — Play Store</option>
        </select>
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? "Adding…" : "Add app"}
      </Button>
      {state?.error ? <p className="w-full text-sm text-destructive">{state.error}</p> : null}
    </form>
  );
}
