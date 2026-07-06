"use client";

import { useMemo, useState, useTransition } from "react";
import { Plus, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { computeTotals, formatMoney } from "@/lib/money-preview";

import { createInvoiceAction, type CreateInvoicePayload } from "./actions";

// Direct-invoice builder — same line-item mechanics as the quote builder but
// with invoice fields (due date instead of validity/terms). Create-only:
// invoices are immutable once issued; corrections go through cancel + reissue.

type ContactOption = { id: string; label: string };
type ProjectOption = { id: string; label: string };
// Unbilled milestones across the tenant's projects; the picker filters by
// the selected project (a milestone can carry exactly one invoice).
type MilestoneOption = { id: string; label: string; projectId: string };
type LineRow = {
  description: string;
  qty: string;
  unitPrice: string;
  taxRate: string;
};

const EMPTY_ROW: LineRow = { description: "", qty: "1", unitPrice: "0.00", taxRate: "0" };

export function InvoiceBuilder({
  contacts,
  projects = [],
  milestones = [],
  defaultProjectId = null,
  defaultMilestoneId = null,
  defaultCurrency,
}: {
  contacts: ContactOption[];
  projects?: ProjectOption[];
  milestones?: MilestoneOption[];
  defaultProjectId?: string | null;
  defaultMilestoneId?: string | null;
  defaultCurrency: string;
}): React.ReactElement {
  const [contactId, setContactId] = useState(contacts[0]?.id ?? "");
  const [projectId, setProjectId] = useState(defaultProjectId ?? "");
  const [milestoneId, setMilestoneId] = useState(defaultMilestoneId ?? "");
  const [currency, setCurrency] = useState(defaultCurrency);
  const [dueDate, setDueDate] = useState("");
  const [notes, setNotes] = useState("");
  const defaultMilestone = milestones.find((m) => m.id === defaultMilestoneId);
  const [items, setItems] = useState<LineRow[]>([
    defaultMilestone
      ? { ...EMPTY_ROW, description: `Milestone: ${defaultMilestone.label}` }
      : { ...EMPTY_ROW },
  ]);

  const projectMilestones = milestones.filter((m) => m.projectId === projectId);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const totals = useMemo(() => computeTotals(items), [items]);

  const addRow = () => setItems((s) => [...s, { ...EMPTY_ROW }]);
  const removeRow = (i: number) =>
    setItems((s) => (s.length === 1 ? s : s.filter((_, idx) => idx !== i)));
  const updateRow = (i: number, patch: Partial<LineRow>) =>
    setItems((s) => s.map((row, idx) => (idx === i ? { ...row, ...patch } : row)));

  const onSubmit = () => {
    if (!contactId) return setError("Pick a contact");
    if (items.some((r) => !r.description.trim())) return setError("Every line needs a description");

    const payload: CreateInvoicePayload = {
      contactId,
      projectId: projectId || null,
      milestoneId: milestoneId || null,
      currency,
      dueDate: dueDate || null,
      notes: notes || undefined,
      items: items.map((r) => ({
        description: r.description.trim(),
        qty: r.qty || "0",
        unitPrice: r.unitPrice || "0",
        taxRate: r.taxRate || "0",
      })),
    };

    startTransition(async () => {
      setError(null);
      const result = await createInvoiceAction(payload);
      if (result?.error) setError(result.error);
    });
  };

  return (
    <div className="flex flex-col gap-6">
      <section className="grid grid-cols-2 gap-4">
        <div className="flex flex-col gap-2">
          <Label htmlFor="contactId">Contact</Label>
          <select
            id="contactId"
            value={contactId}
            onChange={(e) => setContactId(e.target.value)}
            className="h-9 rounded-md border border-input bg-transparent px-3 text-sm"
          >
            <option value="">—</option>
            {contacts.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div className="flex flex-col gap-2">
            <Label htmlFor="currency">Currency</Label>
            <Input
              id="currency"
              value={currency}
              onChange={(e) => setCurrency(e.target.value.toUpperCase())}
              maxLength={3}
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="dueDate">Due date</Label>
            <Input
              id="dueDate"
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
            />
          </div>
        </div>
        {projects.length > 0 ? (
          <div className="col-span-2 grid grid-cols-1 gap-2 md:grid-cols-2">
            <div className="flex flex-col gap-2">
              <Label htmlFor="projectId">
                Project{" "}
                <span className="text-xs font-normal text-muted-foreground">
                  optional — shows under the project&rsquo;s financials
                </span>
              </Label>
              <select
                id="projectId"
                value={projectId}
                onChange={(e) => {
                  setProjectId(e.target.value);
                  setMilestoneId(""); // milestones are per-project
                }}
                className="h-9 rounded-md border border-input bg-transparent px-3 text-sm"
              >
                <option value="">— No project —</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="milestoneId">
                Milestone{" "}
                <span className="text-xs font-normal text-muted-foreground">
                  optional — bill a specific milestone
                </span>
              </Label>
              <select
                id="milestoneId"
                value={milestoneId}
                onChange={(e) => setMilestoneId(e.target.value)}
                disabled={!projectId || projectMilestones.length === 0}
                className="h-9 rounded-md border border-input bg-transparent px-3 text-sm disabled:opacity-50"
              >
                <option value="">
                  {!projectId
                    ? "— Pick a project first —"
                    : projectMilestones.length === 0
                      ? "— No unbilled milestones —"
                      : "— Whole project —"}
                </option>
                {projectMilestones.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        ) : null}
      </section>

      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            Line items
          </h3>
          <Button type="button" variant="outline" size="sm" onClick={addRow}>
            <Plus className="size-4" /> Add line
          </Button>
        </div>
        <div className="overflow-hidden rounded-lg border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-3 py-2 font-medium">Description</th>
                <th className="px-3 py-2 font-medium">Qty</th>
                <th className="px-3 py-2 font-medium">Unit price</th>
                <th className="px-3 py-2 font-medium">Tax %</th>
                <th className="px-3 py-2 font-medium">Total</th>
                <th className="w-8" />
              </tr>
            </thead>
            <tbody className="divide-y">
              {items.map((row, i) => {
                const line = computeTotals([row]);
                return (
                  <tr key={i}>
                    <td className="px-3 py-2">
                      <Input
                        value={row.description}
                        onChange={(e) => updateRow(i, { description: e.target.value })}
                        placeholder="Item description"
                      />
                    </td>
                    <td className="w-24 px-3 py-2">
                      <Input value={row.qty} onChange={(e) => updateRow(i, { qty: e.target.value })} />
                    </td>
                    <td className="w-28 px-3 py-2">
                      <Input
                        value={row.unitPrice}
                        onChange={(e) => updateRow(i, { unitPrice: e.target.value })}
                      />
                    </td>
                    <td className="w-20 px-3 py-2">
                      <Input
                        value={row.taxRate}
                        onChange={(e) => updateRow(i, { taxRate: e.target.value })}
                      />
                    </td>
                    <td className="w-32 px-3 py-2 font-mono text-xs">
                      {formatMoney(line.total, currency)}
                    </td>
                    <td className="px-2 py-2 text-right">
                      <button
                        type="button"
                        onClick={() => removeRow(i)}
                        className="text-muted-foreground hover:text-foreground"
                        aria-label="Remove line"
                      >
                        <X className="size-4" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="ml-auto flex w-64 flex-col gap-2 rounded-md border p-4 text-sm">
        <div className="flex justify-between">
          <span>Subtotal</span>
          <span className="font-mono">{formatMoney(totals.subtotal, currency)}</span>
        </div>
        <div className="flex justify-between">
          <span>Tax</span>
          <span className="font-mono">{formatMoney(totals.taxAmount, currency)}</span>
        </div>
        <div className="mt-2 flex justify-between border-t pt-2 font-semibold">
          <span>Total</span>
          <span className="font-mono">{formatMoney(totals.total, currency)}</span>
        </div>
      </section>

      <section className="flex flex-col gap-2">
        <Label htmlFor="notes">Notes (internal &amp; printed)</Label>
        <textarea
          id="notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={4}
          className="rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm"
        />
      </section>

      {error ? (
        <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      ) : null}

      <div className="flex items-center gap-2">
        <Button type="button" onClick={onSubmit} disabled={isPending}>
          {isPending ? "Creating…" : "Create invoice"}
        </Button>
        <p className="text-xs text-muted-foreground">
          Created as a draft — send it from the invoice page to get the payment link.
        </p>
      </div>
    </div>
  );
}
