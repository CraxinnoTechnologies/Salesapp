"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LeadStatus } from "@prisma/client";

import { createLeadAction, updateLeadAction, type LeadState } from "./actions";

export type LeadFormInitial = {
  id: string;
  contactId: string | null;
  source: string | null;
  status: LeadStatus;
  value: string | null;
  assignedToId: string | null;
  notes: string | null;
};

type Option = { id: string; label: string };

export function LeadForm({
  initial,
  contacts,
  assignees,
}: {
  initial?: LeadFormInitial;
  contacts: Option[];
  assignees: Option[];
}): React.ReactElement {
  const action = initial ? updateLeadAction.bind(null, initial.id) : createLeadAction;
  const [state, formAction, pending] = useActionState<LeadState, FormData>(action, null);

  const inputCls =
    "h-9 rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring";

  return (
    <form action={formAction} className="flex max-w-2xl flex-col gap-4">
      <div className="grid grid-cols-2 gap-4">
        <div className="flex flex-col gap-2">
          <Label htmlFor="contactId">Contact</Label>
          <select id="contactId" name="contactId" defaultValue={initial?.contactId ?? ""} className={inputCls}>
            <option value="">—</option>
            {contacts.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="status">Status</Label>
          <select id="status" name="status" defaultValue={initial?.status ?? LeadStatus.NEW} className={inputCls}>
            {Object.values(LeadStatus).map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div className="flex flex-col gap-2">
          <Label htmlFor="value">Value</Label>
          <Input id="value" name="value" defaultValue={initial?.value ?? ""} placeholder="0.00" />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="source">Source</Label>
          <Input id="source" name="source" defaultValue={initial?.source ?? ""} placeholder="referral, website, …" />
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="assignedToId">Assigned to</Label>
        <select
          id="assignedToId"
          name="assignedToId"
          defaultValue={initial?.assignedToId ?? ""}
          className={inputCls}
        >
          <option value="">Unassigned</option>
          {assignees.map((u) => (
            <option key={u.id} value={u.id}>
              {u.label}
            </option>
          ))}
        </select>
      </div>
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
          {pending ? "Saving…" : initial ? "Save changes" : "Create lead"}
        </Button>
      </div>
    </form>
  );
}
