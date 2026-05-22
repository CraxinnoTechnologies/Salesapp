import type { ReactNode } from "react";

import { MarketingShell } from "@/components/layout/site-shell";

export default function MarketingLayout({
  children,
}: {
  children: ReactNode;
}): React.ReactElement {
  return <MarketingShell>{children}</MarketingShell>;
}
