import { cn } from "@/lib/utils";

/**
 * Period-over-period delta indicator. Positive deltas use chart-1 (the lime
 * accent reserved for positive analytics — see spec §7.5).
 */
export function DeltaBadge({
  value,
  suffix = "%",
}: {
  value: number;
  suffix?: string;
}): React.ReactElement | null {
  if (!Number.isFinite(value) || value === 0) {
    return (
      <span className="text-xs text-muted-foreground">
        — {suffix}
      </span>
    );
  }
  const positive = value > 0;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-xs font-medium",
        positive
          ? "bg-[oklch(0.897_0.196_126.665/0.2)] text-[oklch(0.453_0.124_130.933)] dark:text-[oklch(0.897_0.196_126.665)]"
          : "bg-destructive/10 text-destructive",
      )}
    >
      {positive ? "▲" : "▼"} {Math.abs(value).toFixed(1)}{suffix}
    </span>
  );
}
