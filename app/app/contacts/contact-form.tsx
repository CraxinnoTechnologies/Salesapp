"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  createContactAction,
  updateContactAction,
  type ContactState,
} from "./actions";

type Initial = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  organization: string | null;
  notes: string | null;
};

export function ContactForm({ initial }: { initial?: Initial }): React.ReactElement {
  const action = initial ? updateContactAction.bind(null, initial.id) : createContactAction;
  const [state, formAction, pending] = useActionState<ContactState, FormData>(action, null);

  return (
    <form action={formAction} className="flex max-w-2xl flex-col gap-4">
      <Field label="Name" name="name" defaultValue={initial?.name} error={state?.fieldErrors?.name} required />
      <div className="grid grid-cols-2 gap-4">
        <Field label="Email" name="email" type="email" defaultValue={initial?.email ?? ""} />
        <Field label="Phone" name="phone" defaultValue={initial?.phone ?? ""} />
      </div>
      <Field label="Organization" name="organization" defaultValue={initial?.organization ?? ""} />
      <div className="flex flex-col gap-2">
        <Label htmlFor="notes">Notes</Label>
        <textarea
          id="notes"
          name="notes"
          rows={4}
          defaultValue={initial?.notes ?? ""}
          className="rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
        />
      </div>
      {state?.error ? (
        <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {state.error}
        </p>
      ) : null}
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : initial ? "Save changes" : "Create contact"}
        </Button>
      </div>
    </form>
  );
}

function Field({
  label,
  name,
  type = "text",
  defaultValue,
  required,
  error,
}: {
  label: string;
  name: string;
  type?: string;
  defaultValue?: string;
  required?: boolean;
  error?: string;
}) {
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={name}>{label}</Label>
      <Input id={name} name={name} type={type} defaultValue={defaultValue} required={required} />
      {error ? <p className="text-xs text-destructive">{error}</p> : null}
    </div>
  );
}
