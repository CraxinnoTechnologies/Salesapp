import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { auth } from "@/lib/auth";
import { Role } from "@prisma/client";

// The tenant app/layout.tsx wraps everything under /app/* with the AppShell.
// Here we only enforce the Client-role guard. The sidebar overrides for
// client-only links are added in Phase 4 when the client portal is built out.

export default async function ClientPortalLayout({
  children,
}: {
  children: ReactNode;
}): Promise<React.ReactElement> {
  const session = await auth();
  if (!session?.user?.roles.includes(Role.CLIENT)) {
    notFound();
  }
  return <>{children}</>;
}
