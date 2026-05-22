import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

type Step = { label: string; href: string; done: boolean };

export function OnboardingBanner({
  steps,
}: {
  steps: Step[];
}): React.ReactElement | null {
  const remaining = steps.filter((s) => !s.done);
  if (remaining.length === 0) return null;

  const next = remaining[0]!;

  return (
    <Card>
      <CardContent className="flex flex-col gap-4 p-6 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-col gap-1">
          <p className="text-sm font-semibold">
            {steps.length - remaining.length}/{steps.length} setup steps done
          </p>
          <ol className="flex flex-wrap gap-2 text-xs text-muted-foreground">
            {steps.map((s) => (
              <li key={s.href} className="inline-flex items-center gap-1">
                <span
                  aria-hidden
                  className={s.done ? "text-emerald-500" : "text-muted-foreground"}
                >
                  {s.done ? "✓" : "○"}
                </span>
                <Link href={s.href} className={s.done ? "line-through" : "hover:underline"}>
                  {s.label}
                </Link>
              </li>
            ))}
          </ol>
        </div>
        <Button asChild>
          <Link href={next.href}>Next: {next.label}</Link>
        </Button>
      </CardContent>
    </Card>
  );
}
