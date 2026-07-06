import { Activity, Clock, Flag, Wallet } from "lucide-react";

import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { MilestoneStatus, ProjectStatus } from "@prisma/client";
import type { Decimal } from "@prisma/client/runtime/library";

// 4-cell metrics card — computed entirely from the project payload the page
// already has. No additional DB calls.

// Aggregated from every quote linked to the project: approved (ACCEPTED)
// quotes make up the budget; sent-but-unapproved ones show as pending.
export type ProjectBudget = {
  currency: string;
  accepted: number;
  acceptedCount: number;
  pending: number;
  pendingCount: number;
} | null;

export type ProjectMetricsProps = {
  status: ProjectStatus;
  deliveryDate: Date | null;
  milestones: Array<{ status: MilestoneStatus }>;
  budget: ProjectBudget;
};

function formatMoney(value: Decimal | string | number, currency: string): string {
  const n = typeof value === "number" ? value : Number(value.toString());
  // Compact for >= 10K: $48.2K / $1.2M. Otherwise plain.
  if (Math.abs(n) >= 1_000_000) return `${currency} ${(n / 1_000_000).toFixed(1)}M`;
  if (Math.abs(n) >= 10_000) return `${currency} ${(n / 1_000).toFixed(1)}K`;
  return `${currency} ${n.toFixed(0)}`;
}

export function ProjectMetrics({
  status,
  deliveryDate,
  milestones,
  budget,
}: ProjectMetricsProps): React.ReactElement {
  const total = milestones.length;
  const completed = milestones.filter((m) => m.status === MilestoneStatus.COMPLETED).length;
  const upcoming = milestones.filter((m) => m.status === MilestoneStatus.PENDING).length;
  const inProgress = milestones.filter((m) => m.status === MilestoneStatus.IN_PROGRESS).length;
  const overdue = deliveryDate && deliveryDate.getTime() < Date.now() && status !== ProjectStatus.COMPLETED ? 1 : 0;

  const progressPct = total === 0 ? 0 : Math.round((completed / total) * 100);

  let timelineValue: { primary: string; unit: string; sub: string };
  if (!deliveryDate) {
    timelineValue = { primary: "—", unit: "", sub: "No delivery date" };
  } else {
    const diffDays = Math.ceil((deliveryDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
    if (diffDays < 0) {
      timelineValue = {
        primary: String(Math.abs(diffDays)),
        unit: diffDays === -1 ? "day overdue" : "days overdue",
        sub: status === ProjectStatus.COMPLETED ? "Project completed" : "Past delivery date",
      };
    } else if (diffDays === 0) {
      timelineValue = { primary: "0", unit: "days left", sub: "Due today" };
    } else {
      timelineValue = {
        primary: String(diffDays),
        unit: diffDays === 1 ? "day left" : "days left",
        sub: status === ProjectStatus.ON_HOLD ? "Paused" : "On schedule",
      };
    }
  }

  const budgetDisplay =
    budget && budget.acceptedCount > 0 ? formatMoney(budget.accepted, budget.currency) : "—";
  let budgetSub = "No linked quotes";
  if (budget && budget.acceptedCount > 0 && budget.pendingCount > 0) {
    budgetSub = `${budget.acceptedCount} approved · ${formatMoney(budget.pending, budget.currency)} pending approval`;
  } else if (budget && budget.acceptedCount > 0) {
    budgetSub = `${budget.acceptedCount} approved quote${budget.acceptedCount === 1 ? "" : "s"}`;
  } else if (budget && budget.pendingCount > 0) {
    budgetSub = `${formatMoney(budget.pending, budget.currency)} pending approval`;
  }

  return (
    <Card className="grid grid-cols-2 divide-y divide-x divide-border lg:grid-cols-4 lg:divide-y-0">
      <Cell
        icon={<Activity size={12} strokeWidth={2} />}
        label="Progress"
        valueNode={
          <span className="tabular-nums">
            {progressPct}
            <span className="ml-0.5 text-base font-medium text-muted-foreground">%</span>
          </span>
        }
        extra={
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-foreground/80 transition-[width]"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        }
      />
      <Cell
        icon={<Flag size={12} strokeWidth={2} />}
        label="Milestones"
        valueNode={
          <span className="tabular-nums">
            {completed}
            <span className="ml-1 text-base font-medium text-muted-foreground">/ {total}</span>
          </span>
        }
        sub={
          total === 0
            ? "No milestones yet"
            : `${upcoming + inProgress} upcoming · ${overdue} overdue`
        }
      />
      <Cell
        icon={<Clock size={12} strokeWidth={2} />}
        label="Timeline"
        valueNode={
          <span className="tabular-nums">
            {timelineValue.primary}
            <span className="ml-1 text-base font-medium text-muted-foreground">
              {timelineValue.unit}
            </span>
          </span>
        }
        sub={timelineValue.sub}
      />
      <Cell
        icon={<Wallet size={12} strokeWidth={2} />}
        label="Budget"
        valueNode={<span className="tabular-nums">{budgetDisplay}</span>}
        sub={budgetSub}
      />
    </Card>
  );
}

function Cell({
  icon,
  label,
  valueNode,
  sub,
  extra,
}: {
  icon: React.ReactNode;
  label: string;
  valueNode: React.ReactNode;
  sub?: string;
  extra?: React.ReactNode;
}): React.ReactElement {
  return (
    <div className={cn("flex flex-col gap-1.5 p-5")}>
      <div className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {icon}
        {label}
      </div>
      <div className="text-3xl font-semibold leading-none">{valueNode}</div>
      {extra ? extra : sub ? <div className="text-xs text-muted-foreground">{sub}</div> : null}
    </div>
  );
}
