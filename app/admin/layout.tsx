import { redirect } from "next/navigation";
import { Suspense, type ReactNode } from "react";

import { AppShell } from "@/components/layout/site-shell";
import { ToastListener } from "@/components/toast-listener";
import { auth } from "@/lib/auth";
import { Role } from "@prisma/client";

const adminLinks = [
  { href: "/", label: "Overview" },
  { href: "/companies", label: "Companies" },
  { href: "/subscriptions", label: "Subscriptions" },
  { href: "/plans", label: "Plans" },
  { href: "/admins", label: "Admins" },
  { href: "/settings", label: "Settings" },
];

export default async function AdminLayout({
  children,
}: {
  children: ReactNode;
}): Promise<React.ReactElement> {
  const session = await auth();
  if (!session?.user) {
    redirect("/login");
  }
  if (!session.user.roles.includes(Role.SUPER_ADMIN)) {
    redirect("/login");
  }

  return (
    <AppShell brand="Platform admin" subtitle="SuperAdmin console" links={adminLinks}>
      <Suspense fallback={null}>
        <ToastListener />
      </Suspense>
      {children}
    </AppShell>
  );
}
