"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { TRPCError } from "@trpc/server";

import { getServerCaller } from "@/lib/trpc-caller";
import { LeadStatus } from "@prisma/client";

export type LeadState = { error?: string; fieldErrors?: Record<string, string> } | null;

function readLead(formData: FormData) {
  const value = String(formData.get("value") ?? "").trim();
  return {
    contactId: (String(formData.get("contactId") ?? "").trim() || null) as string | null,
    source: String(formData.get("source") ?? "").trim() || undefined,
    status: (String(formData.get("status") ?? "NEW") as LeadStatus) || LeadStatus.NEW,
    value: value === "" ? null : value,
    assignedToId: (String(formData.get("assignedToId") ?? "").trim() || null) as string | null,
    notes: String(formData.get("notes") ?? "").trim() || undefined,
  };
}

export async function createLeadAction(_prev: LeadState, formData: FormData): Promise<LeadState> {
  const input = readLead(formData);
  try {
    const trpc = await getServerCaller();
    const lead = await trpc.leads.create(input);
    revalidatePath("/leads");
    redirect(`/leads/${lead.id}?toast=${encodeURIComponent("Lead created")}`);
  } catch (err) {
    if (err instanceof TRPCError) return { error: err.message };
    throw err;
  }
}

export async function updateLeadAction(
  id: string,
  _prev: LeadState,
  formData: FormData,
): Promise<LeadState> {
  const input = readLead(formData);
  try {
    const trpc = await getServerCaller();
    await trpc.leads.update({ id, patch: input });
    revalidatePath("/leads");
    revalidatePath(`/leads/${id}`);
    return null;
  } catch (err) {
    if (err instanceof TRPCError) return { error: err.message };
    throw err;
  }
}

export async function setLeadStatusAction(id: string, status: LeadStatus): Promise<void> {
  const trpc = await getServerCaller();
  await trpc.leads.setStatus({ id, status });
  revalidatePath("/leads");
  revalidatePath(`/leads/${id}`);
}

export async function deleteLeadAction(id: string): Promise<void> {
  const trpc = await getServerCaller();
  await trpc.leads.delete({ id });
  revalidatePath("/leads");
  redirect(`/leads?toast=${encodeURIComponent("Lead deleted")}`);
}
