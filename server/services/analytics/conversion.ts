// Conversion funnel: counts of leads in each LeadStatus over a period,
// plus same-period-ago comparison.
//
// Scope:
//   - Manager / CompanyAdmin / SuperAdmin → all leads in the tenant
//   - SalesRep → only their own assigned leads
//
// "In a stage" means the lead currently sits there, optionally created within
// the period. We use createdAt as the cohort filter — that matches the spec
// language ("leads created → contacted → qualified → won").

import "server-only";

import { db } from "@/lib/db";
import { LeadStatus, Role } from "@prisma/client";

import {
  percentChange,
  previousRange,
  rangeFor,
  round1,
  type Period,
  type Range,
} from "./periods";

export type FunnelStage = "NEW" | "CONTACTED" | "QUALIFIED" | "PROPOSAL" | "NEGOTIATION" | "WON" | "LOST";

const STAGE_ORDER: FunnelStage[] = [
  "NEW",
  "CONTACTED",
  "QUALIFIED",
  "PROPOSAL",
  "NEGOTIATION",
  "WON",
];

export type FunnelRow = {
  stage: FunnelStage;
  count: number;
  previousCount: number;
  delta: number;
  deltaPct: number;
  /** rate from the previous stage to this one (NEW = 100% by definition) */
  rateFromPrev: number;
};

export type ConversionResult = {
  period: Period;
  range: Range;
  previousRange: Range;
  stages: FunnelRow[];
  totalLeads: number;
  totalLeadsPrev: number;
  wonRate: number; // % of NEW → WON over the period
  wonRatePrev: number;
};

type Scope = { kind: "all" } | { kind: "own"; userId: string } | { kind: "none" };

export function conversionScopeForRoles(userId: string, roles: Role[]): Scope {
  if (
    roles.includes(Role.SUPER_ADMIN) ||
    roles.includes(Role.COMPANY_ADMIN) ||
    roles.includes(Role.MANAGER)
  ) {
    return { kind: "all" };
  }
  if (roles.includes(Role.SALES_REP)) {
    return { kind: "own", userId };
  }
  return { kind: "none" };
}

async function countByStage(scope: Scope, range: Range): Promise<Map<LeadStatus, number>> {
  if (scope.kind === "none") return new Map();
  const rows = await db.lead.groupBy({
    by: ["status"],
    _count: { _all: true },
    where: {
      createdAt: { gte: range.from, lt: range.to },
      ...(scope.kind === "own" ? { assignedToId: scope.userId } : {}),
    },
  });
  const out = new Map<LeadStatus, number>();
  for (const r of rows) out.set(r.status, r._count._all);
  return out;
}

export async function computeConversion(
  scope: Scope,
  period: Period,
  now: Date = new Date(),
): Promise<ConversionResult> {
  const range = rangeFor(period, now);
  const prev = previousRange(range);

  const [current, previous] = await Promise.all([
    countByStage(scope, range),
    countByStage(scope, prev),
  ]);

  const stages: FunnelRow[] = STAGE_ORDER.map((stage, idx) => {
    const c = current.get(stage as LeadStatus) ?? 0;
    const p = previous.get(stage as LeadStatus) ?? 0;
    const prevStage = idx > 0 ? STAGE_ORDER[idx - 1]! : null;
    const prevStageCount = prevStage ? current.get(prevStage as LeadStatus) ?? 0 : c;
    const rateFromPrev = prevStage
      ? prevStageCount === 0
        ? 0
        : round1((c / prevStageCount) * 100)
      : 100;
    return {
      stage,
      count: c,
      previousCount: p,
      delta: c - p,
      deltaPct: round1(percentChange(c, p)),
      rateFromPrev,
    };
  });

  const totalLeads = [...current.values()].reduce((a, b) => a + b, 0);
  const totalLeadsPrev = [...previous.values()].reduce((a, b) => a + b, 0);
  const wonCurrent = current.get(LeadStatus.WON) ?? 0;
  const wonPrev = previous.get(LeadStatus.WON) ?? 0;

  return {
    period,
    range,
    previousRange: prev,
    stages,
    totalLeads,
    totalLeadsPrev,
    wonRate: totalLeads === 0 ? 0 : round1((wonCurrent / totalLeads) * 100),
    wonRatePrev: totalLeadsPrev === 0 ? 0 : round1((wonPrev / totalLeadsPrev) * 100),
  };
}
