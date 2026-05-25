import { ArrowRight, Check, Flag } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { MilestoneStatus } from "@prisma/client";

// Inline preview of a project's milestones. "View all" links to the dedicated
// /milestones tab for full management. Read-only here — checkboxes reflect
// status but aren't interactive (toggling lives on the management tab).

export type MilestonesPreviewProps = {
  projectId: string;
  milestones: Array<{
    id: string;
    title: string;
    status: MilestoneStatus;
    dueDate: Date | null;
  }>;
};

export function MilestonesPreview({
  projectId,
  milestones,
}: MilestonesPreviewProps): React.ReactElement {
  const completed = milestones.filter((m) => m.status === MilestoneStatus.COMPLETED).length;
  const total = milestones.length;
  const nextUp = milestones.find(
    (m) =>
      (m.status === MilestoneStatus.PENDING || m.status === MilestoneStatus.IN_PROGRESS) &&
      m.dueDate,
  );
  const nextLabel = nextUp?.dueDate
    ? `next on ${nextUp.dueDate.toLocaleDateString(undefined, { month: "short", day: "numeric" })}`
    : null;

  return (
    <Card className="flex flex-col">
      <header className="flex items-start justify-between gap-3 border-b border-border p-5 pb-4">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Flag size={14} strokeWidth={2} />
            Milestones
          </div>
          <div className="text-xs text-muted-foreground">
            {total === 0
              ? "No milestones yet"
              : `${completed} of ${total} completed${nextLabel ? ` · ${nextLabel}` : ""}`}
          </div>
        </div>
        <Button asChild variant="ghost" size="sm">
          <Link href={`/projects/${projectId}/milestones`}>
            View all
            <ArrowRight size={14} strokeWidth={2} />
          </Link>
        </Button>
      </header>

      {milestones.length === 0 ? (
        <div className="p-6 text-sm text-muted-foreground">
          No milestones yet. Add one from the{" "}
          <Link
            href={`/projects/${projectId}/milestones`}
            className="font-medium text-foreground hover:underline"
          >
            Milestones tab
          </Link>
          .
        </div>
      ) : (
        <ol className="divide-y divide-border">
          {milestones.map((m) => (
            <MilestoneRow key={m.id} title={m.title} status={m.status} dueDate={m.dueDate} />
          ))}
        </ol>
      )}
    </Card>
  );
}

function MilestoneRow({
  title,
  status,
  dueDate,
}: {
  title: string;
  status: MilestoneStatus;
  dueDate: Date | null;
}): React.ReactElement {
  const isDone = status === MilestoneStatus.COMPLETED;
  const isActive = status === MilestoneStatus.IN_PROGRESS;
  return (
    <li className="flex items-center gap-3 px-5 py-3">
      <span
        className={cn(
          "flex size-5 shrink-0 items-center justify-center rounded-md border",
          isDone && "border-foreground bg-foreground text-background",
          isActive && "border-foreground",
          !isDone && !isActive && "border-border",
        )}
      >
        {isDone ? <Check size={12} strokeWidth={2.5} /> : null}
      </span>
      <span
        className={cn(
          "flex-1 text-sm",
          isDone && "text-muted-foreground line-through decoration-muted-foreground/60",
        )}
      >
        {title}
      </span>
      {dueDate ? (
        <span className="text-xs tabular-nums text-muted-foreground">
          {dueDate.toLocaleDateString(undefined, { month: "short", day: "numeric" })}
        </span>
      ) : null}
    </li>
  );
}
