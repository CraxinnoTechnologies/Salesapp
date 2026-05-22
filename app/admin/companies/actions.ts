"use server";

import { revalidatePath } from "next/cache";

import { getServerCaller } from "@/lib/trpc-caller";

export async function suspendCompanyAction(id: string): Promise<void> {
  const trpc = await getServerCaller();
  await trpc.admin.companies.suspend({ id });
  revalidatePath("/admin/companies");
  revalidatePath(`/admin/companies/${id}`);
}

export async function unsuspendCompanyAction(id: string): Promise<void> {
  const trpc = await getServerCaller();
  await trpc.admin.companies.unsuspend({ id });
  revalidatePath("/admin/companies");
  revalidatePath(`/admin/companies/${id}`);
}
