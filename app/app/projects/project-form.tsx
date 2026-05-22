"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ProjectStatus } from "@prisma/client";

import {
  createProjectAction,
  updateProjectAction,
  type ProjectState,
} from "./actions";

export type ProjectFormInitial = {
  id: string;
  name: string;
  contactId: string;
  description: string | null;
  status: ProjectStatus;
  startDate: string | null;
  deliveryDate: string | null;
};

type ContactOption = { id: string; label: string };

export function ProjectForm({
  contacts,
  initial,
  fixedQuoteId,
}: {
  contacts: ContactOption[];
  initial?: ProjectFormInitial;
  fixedQuoteId?: string;
}): React.ReactElement {
  const action = initial ? updateProjectAction.bind(null, initial.id) : createProjectAction;
  const [state, formAction, pending] = useActionState<ProjectState, FormData>(action, null);
  const inputCls =
    "h-9 rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring";

  return (
    <form action={formAction} className="flex max-w-2xl flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor="name">Name</Label>
        <Input id="name" name="name" defaultValue={initial?.name} required />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div className="flex flex-col gap-2">
          <Label htmlFor="contactId">Contact</Label>
          <select
            id="contactId"
            name="contactId"
            defaultValue={initial?.contactId ?? contacts[0]?.id ?? ""}
            required
            className={inputCls}
          >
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
          <select
            id="status"
            name="status"
            defaultValue={initial?.status ?? ProjectStatus.ACTIVE}
            className={inputCls}
          >
            {Object.values(ProjectStatus).map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div className="flex flex-col gap-2">
          <Label htmlFor="startDate">Start date</Label>
          <Input id="startDate" name="startDate" type="date" defaultValue={initial?.startDate ?? ""} />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="deliveryDate">Delivery date</Label>
          <Input id="deliveryDate" name="deliveryDate" type="date" defaultValue={initial?.deliveryDate ?? ""} />
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="description">Description</Label>
        <textarea
          id="description"
          name="description"
          rows={4}
          defaultValue={initial?.description ?? ""}
          className="rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm"
        />
      </div>
      {fixedQuoteId ? <input type="hidden" name="quoteId" value={fixedQuoteId} /> : null}

      {state?.error ? (
        <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {state.error}
        </p>
      ) : null}
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : initial ? "Save changes" : "Create project"}
        </Button>
      </div>
    </form>
  );
}
