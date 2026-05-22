"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";

const TABS = [
  { suffix: "", label: "Overview" },
  { suffix: "/milestones", label: "Milestones" },
  { suffix: "/tasks", label: "Tasks" },
  { suffix: "/files", label: "Files" },
  { suffix: "/updates", label: "Updates" },
  { suffix: "/credentials", label: "Credentials" },
  { suffix: "/team", label: "Team" },
];

export function ProjectTabs({ projectId }: { projectId: string }): React.ReactElement {
  const pathname = usePathname();
  const base = `/projects/${projectId}`;

  return (
    <nav className="flex items-center gap-1 border-b">
      {TABS.map((t) => {
        const href = `${base}${t.suffix}`;
        const isActive =
          t.suffix === "" ? pathname === base : pathname === href || pathname?.startsWith(`${href}/`);
        return (
          <Link
            key={t.suffix}
            href={href}
            className={cn(
              "border-b-2 px-3 py-2 text-sm font-medium transition-colors",
              isActive
                ? "border-foreground text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
