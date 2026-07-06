"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { TRPCError } from "@trpc/server";

import { getServerCaller } from "@/lib/trpc-caller";

export type ContactState = { error?: string; fieldErrors?: Record<string, string> } | null;

function read(formData: FormData) {
  return {
    name: String(formData.get("name") ?? "").trim(),
    email: String(formData.get("email") ?? "").trim() || undefined,
    phone: String(formData.get("phone") ?? "").trim() || undefined,
    organization: String(formData.get("organization") ?? "").trim() || undefined,
    notes: String(formData.get("notes") ?? "").trim() || undefined,
  };
}

export async function createContactAction(
  _prev: ContactState,
  formData: FormData,
): Promise<ContactState> {
  const input = read(formData);
  if (!input.name) return { fieldErrors: { name: "Name is required" } };

  try {
    const trpc = await getServerCaller();
    const contact = await trpc.contacts.create(input);
    revalidatePath("/contacts");
    redirect(`/contacts/${contact.id}?toast=${encodeURIComponent("Contact created")}`);
  } catch (err) {
    if (err instanceof TRPCError) return { error: err.message };
    throw err;
  }
}

export async function updateContactAction(
  id: string,
  _prev: ContactState,
  formData: FormData,
): Promise<ContactState> {
  const input = read(formData);
  try {
    const trpc = await getServerCaller();
    await trpc.contacts.update({ id, patch: input });
    revalidatePath("/contacts");
    revalidatePath(`/contacts/${id}`);
    return null;
  } catch (err) {
    if (err instanceof TRPCError) return { error: err.message };
    throw err;
  }
}

export async function deleteContactAction(id: string): Promise<void> {
  const trpc = await getServerCaller();
  await trpc.contacts.delete({ id });
  revalidatePath("/contacts");
  redirect(`/contacts?toast=${encodeURIComponent("Contact deleted")}`);
}
