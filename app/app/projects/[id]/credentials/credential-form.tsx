"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { useSuccessToast } from "@/components/toast-listener";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { addCredentialAction, type CredentialState } from "./actions";

const TYPES = ["login", "api_key", "ssh", "database", "other"];

export function CredentialForm({ projectId }: { projectId: string }): React.ReactElement {
  const action = addCredentialAction.bind(null, projectId);
  const [state, formAction, pending] = useActionState<CredentialState, FormData>(action, null);
  useSuccessToast(state?.ok ? state : null, "Credential added");
  const inputCls =
    "h-9 rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring";

  return (
    <form action={formAction} className="flex flex-col gap-3 rounded-md border p-4">
      <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
        Add credential
      </h3>
      <div className="flex flex-col gap-2">
        <Label htmlFor="label">Label</Label>
        <Input id="label" name="label" placeholder="Production database" required />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="type">Type</Label>
        <select id="type" name="type" className={inputCls} required defaultValue="login">
          {TYPES.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="value">Secret value</Label>
        <Input id="value" name="value" type="password" required autoComplete="new-password" />
        <p className="text-xs text-muted-foreground">
          Encrypted with AES-256-GCM. Stored ciphertext only.
        </p>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="notes">Notes (not secret)</Label>
        <textarea
          id="notes"
          name="notes"
          rows={2}
          className="rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm"
          placeholder="URL, username, anything that isn't itself secret"
        />
      </div>
      {state?.error ? (
        <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {state.error}
        </p>
      ) : null}
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Add credential"}
        </Button>
      </div>
    </form>
  );
}
