"use server";

import { headers } from "next/headers";
import { AuthError } from "next-auth";
import { z } from "zod";

import { signIn } from "@/lib/auth";
import { db } from "@/lib/db";
import { resolveLoginRedirect } from "@/lib/redirects";

const schema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export type LoginState = { error?: string } | null;

export async function loginAction(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const parsed = schema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    return { error: "Enter a valid email and password" };
  }

  // Compute the redirect target BEFORE signIn. We can't call `auth()` after a
  // server-action signIn because the new session cookie lives on the response,
  // not the incoming request. By passing `redirectTo` to signIn, Auth.js writes
  // the cookie AND throws NEXT_REDIRECT in one shot, so both reach the browser.
  //
  // We deliberately do a (cheap) email lookup here. This pre-leaks email
  // existence the same way Auth.js's credentials provider already does, so no
  // new info-disclosure surface.
  const user = await db.$raw.user.findUnique({
    where: { email: parsed.data.email.toLowerCase() },
    select: { id: true, companyId: true, roles: true, passwordHash: true },
  });
  if (!user?.passwordHash) {
    return { error: "Invalid email or password" };
  }

  const h = await headers();
  const host = h.get("host") ?? "localhost:3000";
  const port = host.includes(":") ? host.split(":")[1] : null;
  const protocol = h.get("x-forwarded-proto") ?? "http";

  const target = await resolveLoginRedirect(user, { protocol, port });

  try {
    await signIn("credentials", {
      email: parsed.data.email,
      password: parsed.data.password,
      redirectTo: target,
    });
  } catch (err) {
    // signIn throws NEXT_REDIRECT on success; let the runtime handle it.
    if (err instanceof AuthError) {
      return { error: "Invalid email or password" };
    }
    throw err;
  }

  // Unreachable in success — signIn throws NEXT_REDIRECT above.
  return null;
}
