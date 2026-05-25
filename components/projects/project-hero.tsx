import { Calendar, Clock, MoreHorizontal, User as UserIcon } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ProjectStatus } from "@prisma/client";

import { ShareLinkButton } from "./share-link-button";

// Hero — eyebrow + display title + status pill + sub-line + actions.
// Pure presentational; data computed by the page server component.

const STATUS_PILL: Record<ProjectStatus, { dot: string; text: string; label: string; bg: string }> =
  {
    ACTIVE: {
      dot: "bg-emerald-500",
      text: "text-emerald-700 dark:text-emerald-300",
      bg: "bg-emerald-500/10",
      label: "Active",
    },
    ON_HOLD: {
      dot: "bg-amber-500",
      text: "text-amber-700 dark:text-amber-300",
      bg: "bg-amber-500/10",
      label: "On hold",
    },
    COMPLETED: {
      dot: "bg-emerald-500",
      text: "text-emerald-700 dark:text-emerald-300",
      bg: "bg-emerald-500/10",
      label: "Completed",
    },
    CANCELLED: {
      dot: "bg-muted-foreground",
      text: "text-muted-foreground line-through",
      bg: "bg-muted",
      label: "Cancelled",
    },
  };

function formatDateRange(start: Date | null, delivery: Date | null): string | null {
  if (!start && !delivery) return null;
  const fmt = (d: Date) =>
    d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
  if (start && delivery) return `${fmt(start)} → ${fmt(delivery)}`;
  return fmt((start ?? delivery)!);
}

function daysRemainingLabel(delivery: Date | null): string | null {
  if (!delivery) return null;
  const diffMs = delivery.getTime() - Date.now();
  const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
  if (diffDays < 0) return `${Math.abs(diffDays)} day${Math.abs(diffDays) === 1 ? "" : "s"} overdue`;
  if (diffDays === 0) return "Due today";
  return `${diffDays} day${diffDays === 1 ? "" : "s"} remaining`;
}

export type ProjectHeroProps = {
  projectId: string;
  projectName: string;
  status: ProjectStatus;
  contact: { id: string; name: string; organization: string | null };
  startDate: Date | null;
  deliveryDate: Date | null;
};

export function ProjectHero({
  projectId,
  projectName,
  status,
  contact,
  startDate,
  deliveryDate,
}: ProjectHeroProps): React.ReactElement {
  const pill = STATUS_PILL[status];
  const dates = formatDateRange(startDate, deliveryDate);
  const remaining = daysRemainingLabel(deliveryDate);
  const isOverdue = remaining?.endsWith("overdue") || remaining === "Due today";

  return (
    <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
          <span className="inline-block size-1 rounded-full bg-muted-foreground/60" />
          <span>Project · {projectId.slice(-6).toUpperCase()}</span>
        </div>
        <h1 className="text-4xl font-semibold tracking-tight">{projectName}</h1>
        <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
          <span
            className={cn(
              "inline-flex items-center gap-2 rounded-full px-2.5 py-1 text-xs font-medium",
              pill.bg,
              pill.text,
            )}
          >
            <span className="relative inline-flex size-1.5">
              {(status === ProjectStatus.ACTIVE || status === ProjectStatus.COMPLETED) && (
                <span className={cn("absolute inset-0 animate-ping rounded-full opacity-60", pill.dot)} />
              )}
              <span className={cn("relative size-1.5 rounded-full", pill.dot)} />
            </span>
            {pill.label}
          </span>

          <span className="size-1 rounded-full bg-border" />

          <Link
            href={`/contacts/${contact.id}`}
            className="inline-flex items-center gap-1.5 hover:text-foreground"
          >
            <UserIcon size={14} strokeWidth={1.75} />
            <span>
              {contact.name}
              {contact.organization ? ` · ${contact.organization}` : ""}
            </span>
          </Link>

          {dates ? (
            <>
              <span className="size-1 rounded-full bg-border" />
              <span className="inline-flex items-center gap-1.5">
                <Calendar size={14} strokeWidth={1.75} />
                {dates}
              </span>
            </>
          ) : null}

          {remaining ? (
            <>
              <span className="size-1 rounded-full bg-border" />
              <span
                className={cn(
                  "inline-flex items-center gap-1.5",
                  isOverdue && "text-amber-600 dark:text-amber-400",
                )}
              >
                <Clock size={14} strokeWidth={1.75} />
                {remaining}
              </span>
            </>
          ) : null}
        </div>
      </div>

      <div className="flex items-center gap-2">
        <ShareLinkButton />
        <Button variant="outline" size="icon" aria-label="More actions">
          <MoreHorizontal size={16} />
        </Button>
      </div>
    </header>
  );
}
