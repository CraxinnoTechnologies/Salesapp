"use server";

import { revalidatePath } from "next/cache";
import { TRPCError } from "@trpc/server";

import { getServerCaller } from "@/lib/trpc-caller";
import { Role } from "@prisma/client";

export type InviteState = {
  error?: string;
  invite?: { id: string; token: string; email: string };
} | null;

const ALLOWED_INVITE_ROLES = [
  Role.COMPANY_ADMIN,
  Role.MANAGER,
  Role.SALES_REP,
  Role.TEAM_MEMBER,
  Role.CLIENT,
] as const;

export async function inviteAction(_prev: InviteState, formData: FormData): Promise<InviteState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const name = String(formData.get("name") ?? "").trim() || undefined;
  const roles = ALLOWED_INVITE_ROLES.filter((r) => formData.get(`role_${r}`) === "on");

  if (!email) return { error: "Email is required" };
  if (roles.length === 0) return { error: "Pick at least one role" };

  try {
    const trpc = await getServerCaller();
    const invite = await trpc.team.invite({ email, name, roles });
    revalidatePath("/settings/team");
    return { invite: { id: invite.id, token: invite.token, email: invite.email } };
  } catch (err) {
    if (err instanceof TRPCError) return { error: err.message };
    throw err;
  }
}

export async function revokeInviteAction(id: string): Promise<void> {
  const trpc = await getServerCaller();
  await trpc.team.revoke({ id });
  revalidatePath("/settings/team");
}
