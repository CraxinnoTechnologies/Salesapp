"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { signIn } from "@/lib/auth";
import { tenantBaseUrl } from "@/lib/redirects";
import { getServerCaller } from "@/lib/trpc-caller";

const schema = z.object({
  companyName: z.string().min(1, "Company name is required"),
  subdomain: z
    .string()
    .min(1, "Pick a subdomain")
    .max(63)
    .regex(/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/, {
      message: "Lowercase letters, numbers and hyphens only",
    }),
  adminName: z.string().min(1, "Your name is required"),
  adminEmail: z.string().email("Enter a valid email"),
  adminPassword: z.string().min(10, "At least 10 characters"),
});

export type SignupState = {
  fieldErrors?: Partial<Record<keyof z.infer<typeof schema>, string>>;
  formError?: string;
} | null;

export async function signupAction(_prev: SignupState, formData: FormData): Promise<SignupState> {
  const parsed = schema.safeParse({
    companyName: formData.get("companyName"),
    subdomain: formData.get("subdomain"),
    adminName: formData.get("adminName"),
    adminEmail: formData.get("adminEmail"),
    adminPassword: formData.get("adminPassword"),
  });

  if (!parsed.success) {
    const fieldErrors: NonNullable<SignupState>["fieldErrors"] = {};
    for (const [key, msgs] of Object.entries(parsed.error.flatten().fieldErrors)) {
      if (msgs && msgs.length > 0) {
        fieldErrors![key as keyof z.infer<typeof schema>] = msgs[0]!;
      }
    }
    return { fieldErrors };
  }

  let provisioned: { subdomain: string };
  try {
    const trpc = await getServerCaller();
    provisioned = await trpc.signup.createCompany(parsed.data);
  } catch (err) {
    if (err instanceof TRPCError) {
      // Map onto a friendly field error where we know which input is at fault.
      if (err.code === "CONFLICT" && err.message.toLowerCase().includes("workspace")) {
        return { fieldErrors: { subdomain: err.message } };
      }
      if (err.code === "CONFLICT" && err.message.toLowerCase().includes("email")) {
        return { fieldErrors: { adminEmail: err.message } };
      }
      return { formError: err.message };
    }
    console.error("Signup failed:", err);
    return { formError: "Couldn't create your workspace. Please try again." };
  }

  // Sign the new admin in immediately so the cookie is set on the parent domain.
  try {
    await signIn("credentials", {
      email: parsed.data.adminEmail,
      password: parsed.data.adminPassword,
      redirect: false,
    });
  } catch (err) {
    console.error("Auto sign-in after signup failed:", err);
    redirect("/login");
  }

  const h = await headers();
  const host = h.get("host") ?? "localhost:3000";
  const port = host.includes(":") ? host.split(":")[1] : null;
  const protocol = h.get("x-forwarded-proto") ?? "http";

  redirect(tenantBaseUrl(provisioned.subdomain, { protocol, port }));
}
