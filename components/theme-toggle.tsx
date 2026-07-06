"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

// Toggle between light, dark, and system. Cycles in that order on each click.
// next-themes is already wired in app/layout.tsx with attribute="class" and
// enableSystem, so toggling here flips the `class="dark"` on <html> and every
// component using the design tokens (`bg-background`, `text-foreground`, …)
// switches instantly.
//
// Renders an empty button slot on the server / first paint so the icon doesn't
// hydrate-mismatch when the resolved theme differs from the SSR default. Once
// mounted on the client, the correct icon swaps in.

const ORDER = ["light", "dark", "system"] as const;
type Choice = (typeof ORDER)[number];

const ICON: Record<Choice, React.ComponentType<{ size?: number; strokeWidth?: number }>> = {
  light: Sun,
  dark: Moon,
  system: Monitor,
};

const NEXT_LABEL: Record<Choice, string> = {
  light: "Switch to dark theme",
  dark: "Switch to system theme",
  system: "Switch to light theme",
};

export function ThemeToggle({ className }: { className?: string }): React.ReactElement {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const current: Choice =
    theme === "dark" || theme === "light" || theme === "system" ? theme : "system";

  function cycle(): void {
    const idx = ORDER.indexOf(current);
    const next = ORDER[(idx + 1) % ORDER.length]!;
    setTheme(next);
  }

  const Icon = ICON[current];

  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={cycle}
      // Empty placeholder on first paint avoids a hydration warning. The button
      // is still keyboard-focusable so layout doesn't shift.
      aria-label={mounted ? NEXT_LABEL[current] : "Theme toggle"}
      className={cn("text-muted-foreground hover:text-foreground", className)}
    >
      {mounted ? <Icon size={16} strokeWidth={1.75} /> : null}
    </Button>
  );
}
