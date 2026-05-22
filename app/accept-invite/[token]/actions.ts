"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { TRPCError } from "@trpc/server";

import { signIn } from "@/lib/auth";
import { tenantBaseUrl } from "@/lib/redirects";
import { getServerCaller } from "@/lib/trpc-caller";

export type AcceptState = { error?: string } | null;

export async function acceptInviteAction(
  token: string,
  _prev: AcceptState,
  formData: FormData,
): Promise<AcceptState> {
  const name = String(formData.get("name") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!name) return { error: "Your name is required" };
  if (password.length < 10) return { error: "Password must be at least 10 characters" };

  let result: { email: string; companySubdomain: string };
  try {
    const trpc = await getServerCaller();
    result = await trpc.invitations.accept({ token, name, password });
  } catch (err) {
    if (err instanceof TRPCError) return { error: err.message };
    throw err;
  }

  try {
    await signIn("credentials", {
      email: result.email,
      password,
      redirect: false,
    });
  } catch {
    redirect(`/login`);
  }

  const h = await headers();
  const host = h.get("host") ?? "localhost:3000";
  const port = host.includes(":") ? host.split(":")[1] : null;
  const protocol = h.get("x-forwarded-proto") ?? "http";
  redirect(tenantBaseUrl(result.companySubdomain, { protocol, port }));
}
