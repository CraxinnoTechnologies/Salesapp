"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { computeTotals, formatMoney } from "@/lib/money-preview";
import {
  createQuoteAction,
  updateQuoteAction,
  type CreateQuotePayload,
} from "./actions";

type ContactOption = { id: string; label: string };
type ProjectOption = { id: string; label: string };
type LineRow = {
  description: string;
  qty: string;
  unitPrice: string;
  taxRate: string;
};

export type QuoteBuilderInitial = {
  id: string;
  contactId: string;
  projectId: string | null;
  currency: string;
  validUntil: string | null;
  notes: string | null;
  termsText: string | null;
  items: LineRow[];
};

const EMPTY_ROW: LineRow = { description: "", qty: "1", unitPrice: "0.00", taxRate: "0" };

export function QuoteBuilder({
  contacts,
  projects = [],
  defaultProjectId = null,
  defaultCurrency,
  initial,
}: {
  contacts: ContactOption[];
  projects?: ProjectOption[];
  defaultProjectId?: string | null;
  defaultCurrency: string;
  initial?: QuoteBuilderInitial;
}): React.ReactElement {
  const router = useRouter();
  const [contactId, setContactId] = useState(initial?.contactId ?? contacts[0]?.id ?? "");
  const [projectId, setProjectId] = useState(initial?.projectId ?? defaultProjectId ?? "");
  const [currency, setCurrency] = useState(initial?.currency ?? defaultCurrency);
  const [validUntil, setValidUntil] = useState(initial?.validUntil ?? "");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [termsText, setTermsText] = useState(initial?.termsText ?? "");
  const [items, setItems] = useState<LineRow[]>(initial?.items ?? [{ ...EMPTY_ROW }]);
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

    const payload: CreateQuotePayload = {
      contactId,
      projectId: projectId || null,
      currency,
      validUntil: validUntil || null,
      notes: notes || undefined,
      termsText: termsText || undefined,
      items: items.map((r) => ({
        description: r.description.trim(),
        qty: r.qty || "0",
        unitPrice: r.unitPrice || "0",
        taxRate: r.taxRate || "0",
      })),
    };

    startTransition(async () => {
      setError(null);
      const result = initial
        ? await updateQuoteAction(initial.id, payload)
        : await createQuoteAction(payload);
      if (result?.error) setError(result.error);
      else if (initial) router.refresh();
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
            <Label htmlFor="validUntil">Valid until</Label>
            <Input
              id="validUntil"
              type="date"
              value={validUntil}
              onChange={(e) => setValidUntil(e.target.value)}
            />
          </div>
        </div>
        {projects.length > 0 ? (
          <div className="col-span-2 flex flex-col gap-2">
            <Label htmlFor="projectId">
              Project{" "}
              <span className="text-xs font-normal text-muted-foreground">
                optional — link change-request quotes; accepted ones count toward the project
                budget
              </span>
            </Label>
            <select
              id="projectId"
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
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
                    <td className="px-3 py-2 w-24">
                      <Input value={row.qty} onChange={(e) => updateRow(i, { qty: e.target.value })} />
                    </td>
                    <td className="px-3 py-2 w-28">
                      <Input
                        value={row.unitPrice}
                        onChange={(e) => updateRow(i, { unitPrice: e.target.value })}
                      />
                    </td>
                    <td className="px-3 py-2 w-20">
                      <Input
                        value={row.taxRate}
                        onChange={(e) => updateRow(i, { taxRate: e.target.value })}
                      />
                    </td>
                    <td className="px-3 py-2 w-32 font-mono text-xs">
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

      <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor="notes">Notes (internal &amp; printed)</Label>
          <textarea
            id="notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={4}
            className="rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm"
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="termsText">Terms</Label>
          <textarea
            id="termsText"
            value={termsText}
            onChange={(e) => setTermsText(e.target.value)}
            rows={4}
            className="rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm"
          />
        </div>
      </section>

      {error ? (
        <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      ) : null}

      <div className="flex items-center gap-2">
        <Button type="button" onClick={onSubmit} disabled={isPending}>
          {isPending ? "Saving…" : initial ? "Save changes" : "Create quote"}
        </Button>
      </div>
    </div>
  );
}
