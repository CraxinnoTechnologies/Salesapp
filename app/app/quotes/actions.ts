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

export type QuoteState = { error?: string } | null;

export type CreateQuotePayload = {
  contactId: string;
  leadId?: string | null;
  projectId?: string | null;
  currency?: string;
  validUntil?: string | null;
  notes?: string;
  termsText?: string;
  items: LineItem[];
};

export async function createQuoteAction(payload: CreateQuotePayload): Promise<QuoteState> {
  try {
    const trpc = await getServerCaller();
    const quote = await trpc.quotes.create({
      contactId: payload.contactId,
      leadId: payload.leadId ?? undefined,
      projectId: payload.projectId ?? undefined,
      currency: payload.currency,
      validUntil: payload.validUntil ? new Date(payload.validUntil) : undefined,
      notes: payload.notes,
      termsText: payload.termsText,
      items: payload.items,
    });
    revalidatePath("/quotes");
    redirect(`/quotes/${quote.id}?toast=${encodeURIComponent("Quote created")}`);
  } catch (err) {
    if (err instanceof TRPCError) return { error: err.message };
    throw err;
  }
}

export async function updateQuoteAction(
  id: string,
  payload: CreateQuotePayload,
): Promise<QuoteState> {
  try {
    const trpc = await getServerCaller();
    await trpc.quotes.update({
      id,
      patch: {
        contactId: payload.contactId,
        leadId: payload.leadId ?? undefined,
        projectId: payload.projectId ?? null,
        currency: payload.currency,
        validUntil: payload.validUntil ? new Date(payload.validUntil) : undefined,
        notes: payload.notes,
        termsText: payload.termsText,
        items: payload.items,
      },
    });
    revalidatePath("/quotes");
    revalidatePath(`/quotes/${id}`);
    return null;
  } catch (err) {
    if (err instanceof TRPCError) return { error: err.message };
    throw err;
  }
}

export async function sendQuoteAction(id: string): Promise<void> {
  const trpc = await getServerCaller();
  await trpc.quotes.send({ id });
  revalidatePath("/quotes");
  revalidatePath(`/quotes/${id}`);
}
