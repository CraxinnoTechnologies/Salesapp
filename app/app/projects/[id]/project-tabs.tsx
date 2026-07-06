"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { cn } from "@/lib/utils";

// Route-based tabs with an animated underline indicator. URLs stay shareable
// (matches Phase 4 deep-link patterns) while the visual treatment matches
// the design handoff. Counts are passed in by the parent so this component
// stays free of data dependencies.

type Tab = { suffix: string; label: string; count?: number | null };

export function ProjectTabs({
  projectId,
  counts,
}: {
  projectId: string;
  counts: { milestones?: number; tasks?: number; files?: number; team?: number; credentials?: number; apps?: number; discussion?: number };
}): React.ReactElement {
  const pathname = usePathname();
  const base = `/projects/${projectId}`;
  const containerRef = useRef<HTMLDivElement>(null);
  const [underline, setUnderline] = useState<{ left: number; width: number } | null>(null);

  const tabs: Tab[] = [
    { suffix: "", label: "Overview" },
    { suffix: "/milestones", label: "Milestones", count: counts.milestones },
    { suffix: "/apps", label: "Apps", count: counts.apps },
    { suffix: "/tasks", label: "Tasks", count: counts.tasks },
    { suffix: "/files", label: "Files", count: counts.files },
    { suffix: "/updates", label: "Updates" },
    { suffix: "/discussion", label: "Discussion", count: counts.discussion },
    { suffix: "/credentials", label: "Credentials", count: counts.credentials },
    { suffix: "/team", label: "Team", count: counts.team },
  ];

  const activeIndex = tabs.findIndex((t) => {
    const href = `${base}${t.suffix}`;
    return t.suffix === "" ? pathname === base : pathname === href || pathname?.startsWith(`${href}/`);
  });

  // Re-measure the underline whenever the active tab changes or the layout
  // reflows (resize, font load shifts).
  useEffect(() => {
    function reflow(): void {
      if (!containerRef.current || activeIndex < 0) return;
      const el = containerRef.current.querySelector<HTMLAnchorElement>(
        `[data-tab-idx="${activeIndex}"]`,
      );
      if (!el) return;
      const rowRect = containerRef.current.getBoundingClientRect();
      const r = el.getBoundingClientRect();
      setUnderline({ left: r.left - rowRect.left, width: r.width });
    }
    reflow();
    window.addEventListener("resize", reflow);
    return () => window.removeEventListener("resize", reflow);
  }, [activeIndex, pathname]);

  return (
    <div className="relative border-b border-border">
      <nav ref={containerRef} className="relative flex items-center gap-1 overflow-x-auto">
        {tabs.map((t, idx) => {
          const href = `${base}${t.suffix}`;
          const isActive = idx === activeIndex;
          return (
            <Link
              key={t.suffix}
              href={href}
              data-tab-idx={idx}
              className={cn(
                "relative inline-flex items-center gap-1.5 whitespace-nowrap px-3 py-3 text-sm font-medium transition-colors",
                isActive ? "text-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <span>{t.label}</span>
              {typeof t.count === "number" ? (
                <span
                  className={cn(
                    "rounded-full px-1.5 py-0.5 text-[11px] tabular-nums",
                    isActive
                      ? "bg-foreground/10 text-foreground"
                      : "bg-muted text-muted-foreground",
                  )}
                >
                  {t.count}
                </span>
              ) : null}
            </Link>
          );
        })}
        <span
          aria-hidden
          className="pointer-events-none absolute bottom-0 h-0.5 bg-foreground transition-[left,width] duration-200 ease-out"
          style={{
            left: underline?.left ?? 0,
            width: underline?.width ?? 0,
            opacity: underline ? 1 : 0,
          }}
        />
      </nav>
    </div>
  );
}
