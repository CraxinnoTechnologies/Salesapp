"use client";

import { useActionState } from "react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createPlanAction, updatePlanAction, type PlanFormState } from "./actions";

type PlanInitial = {
  id: string;
  name: string;
  basePrice: string;
  includedSeats: number;
  extraSeatPrice: string;
  currency: string;
  billingPeriod: "MONTHLY" | "YEARLY";
  trialDays: number;
  features: Record<string, boolean>;
};

const FEATURE_KEYS = ["leads", "quotes", "invoices", "projects", "clientPortal"] as const;
const FEATURE_LABELS: Record<(typeof FEATURE_KEYS)[number], string> = {
  leads: "Lead pipeline",
  quotes: "Quotes",
  invoices: "Invoices",
  projects: "Projects",
  clientPortal: "Client portal",
};

export function PlanForm({ initial }: { initial?: PlanInitial }): React.ReactElement {
  const action = initial ? updatePlanAction.bind(null, initial.id) : createPlanAction;
  const [state, formAction, pending] = useActionState<PlanFormState, FormData>(action, null);

  return (
    <form action={formAction} className="flex max-w-2xl flex-col gap-5">
      <Field label="Plan name" name="name" defaultValue={initial?.name} />
      <div className="grid grid-cols-2 gap-4">
        <Field label="Base price" name="basePrice" defaultValue={initial?.basePrice ?? "29"} />
        <Field label="Currency" name="currency" defaultValue={initial?.currency ?? "USD"} />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <Field
          label="Included seats"
          name="includedSeats"
          type="number"
          min={1}
          defaultValue={String(initial?.includedSeats ?? 5)}
        />
        <Field
          label="Extra seat price"
          name="extraSeatPrice"
          defaultValue={initial?.extraSeatPrice ?? "3"}
        />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div className="flex flex-col gap-2">
          <Label htmlFor="billingPeriod">Billing period</Label>
          <select
            id="billingPeriod"
            name="billingPeriod"
            defaultValue={initial?.billingPeriod ?? "MONTHLY"}
            className="h-9 rounded-md border border-input bg-transparent px-3 py-1 text-sm"
          >
            <option value="MONTHLY">Monthly</option>
            <option value="YEARLY">Yearly</option>
          </select>
        </div>
        <Field
          label="Trial days"
          name="trialDays"
          type="number"
          min={0}
          defaultValue={String(initial?.trialDays ?? 14)}
        />
      </div>

      <fieldset className="flex flex-col gap-2 rounded-md border p-4">
        <legend className="px-2 text-sm font-medium">Features</legend>
        {FEATURE_KEYS.map((key) => (
          <label key={key} className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              name={`feature_${key}`}
              defaultChecked={initial?.features?.[key] ?? true}
            />
            {FEATURE_LABELS[key]}
          </label>
        ))}
      </fieldset>

      {state?.error ? (
        <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {state.error}
        </p>
      ) : null}

      <div className="flex items-center gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : initial ? "Save changes" : "Create plan"}
        </Button>
        <Button asChild variant="ghost">
          <Link href="/admin/plans">Cancel</Link>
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
  min,
}: {
  label: string;
  name: string;
  type?: string;
  defaultValue?: string;
  min?: number;
}): React.ReactElement {
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={name}>{label}</Label>
      <Input id={name} name={name} type={type} defaultValue={defaultValue} min={min} required />
    </div>
  );
}
