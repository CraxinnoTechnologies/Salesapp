"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { TRPCError } from "@trpc/server";

import { getServerCaller } from "@/lib/trpc-caller";

type LineItem = {
  description: string;
  qty: string;
  unitPrice: string;
  taxRate?: string;
};

export type InvoiceState = { error?: string } | null;

export type CreateInvoicePayload = {
  contactId: string;
  projectId?: string | null;
  milestoneId?: string | null;
  currency?: string;
  dueDate?: string | null;
  notes?: string;
  items: LineItem[];
};

export async function createInvoiceAction(payload: CreateInvoicePayload): Promise<InvoiceState> {
  try {
    const trpc = await getServerCaller();
    const invoice = await trpc.invoices.create({
      contactId: payload.contactId,
      projectId: payload.projectId ?? undefined,
      milestoneId: payload.milestoneId ?? undefined,
      currency: payload.currency,
      dueDate: payload.dueDate ? new Date(payload.dueDate) : undefined,
      notes: payload.notes,
      items: payload.items,
    });
    revalidatePath("/invoices");
    redirect(`/invoices/${invoice!.id}?toast=${encodeURIComponent("Invoice created")}`);
  } catch (err) {
    if (err instanceof TRPCError) return { error: err.message };
    throw err;
  }
}

export async function sendInvoiceAction(id: string): Promise<void> {
  const trpc = await getServerCaller();
  await trpc.invoices.send({ id });
  revalidatePath("/invoices");
  revalidatePath(`/invoices/${id}`);
}

// Link/unlink an existing invoice to a milestone. Errors surface through the
// toast system (?toast=…&toastType=error) since this runs from a plain form.
export async function setInvoiceMilestoneAction(id: string, formData: FormData): Promise<void> {
  const milestoneId = String(formData.get("milestoneId") ?? "").trim() || null;
  try {
    const trpc = await getServerCaller();
    await trpc.invoices.setMilestone({ id, milestoneId });
  } catch (err) {
    if (err instanceof TRPCError) {
      redirect(`/invoices/${id}?toast=${encodeURIComponent(err.message)}&toastType=error`);
    }
    throw err;
  }
  revalidatePath(`/invoices/${id}`);
  redirect(
    `/invoices/${id}?toast=${encodeURIComponent(
      milestoneId ? "Milestone linked" : "Milestone unlinked",
    )}`,
  );
}
