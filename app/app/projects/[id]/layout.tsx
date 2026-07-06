import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { ProjectHero } from "@/components/projects/project-hero";
import { ProjectMetrics, type ProjectBudget } from "@/components/projects/project-metrics";
import { QuoteStatus } from "@prisma/client";

import { loadProject } from "./_load";
import { ProjectTabs } from "./project-tabs";

// Budget = sum of APPROVED (accepted) linked quotes; quotes still out with
// the client show as pending. The origin quote is merged in for projects
// created before the back-link existed. Display-only aggregation — money
// stays Decimal everywhere it's stored or computed for billing.
function computeBudget(project: Awaited<ReturnType<typeof loadProject>>): ProjectBudget {
  type QuoteLite = { id: string; status: QuoteStatus; total: unknown; currency: string };
  const quotes: QuoteLite[] = [...project.linkedQuotes];
  if (project.quote && !quotes.some((q) => q.id === project.quote!.id)) {
    quotes.push(project.quote);
  }
  if (quotes.length === 0) return null;

  const toNumber = (v: unknown): number => Number(String(v));
  const accepted = quotes.filter((q) => q.status === QuoteStatus.ACCEPTED);
  const pending = quotes.filter(
    (q) =>
      q.status === QuoteStatus.DRAFT ||
      q.status === QuoteStatus.SENT ||
      q.status === QuoteStatus.VIEWED,
  );
  return {
    currency: accepted[0]?.currency ?? quotes[0]!.currency,
    accepted: accepted.reduce((sum, q) => sum + toNumber(q.total), 0),
    acceptedCount: accepted.length,
    pending: pending.reduce((sum, q) => sum + toNumber(q.total), 0),
    pendingCount: pending.length,
  };
}

export const dynamic = "force-dynamic";

// The layout owns the chrome shown across every project sub-route:
//   - Hero (title, status, contact, dates, days remaining, share/more)
//   - Animated underline tabs (Overview / Milestones / Tasks / Files /
//     Updates / Credentials / Team) with live counts
//
// Each child route renders below this. Counts come from project._count so we
// avoid an extra round-trip for the tab pills. Team count is members.length
// because the project payload includes the full list.

export default async function ProjectDetailLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ id: string }>;
}): Promise<React.ReactElement> {
  const { id } = await params;

  let project: Awaited<ReturnType<typeof loadProject>>;
  try {
    project = await loadProject(id);
  } catch {
    notFound();
  }

  return (
    <div className="flex flex-col gap-6">
      <ProjectHero
        projectId={project.id}
        projectName={project.name}
        status={project.status}
        contact={{
          id: project.contact.id,
          name: project.contact.name,
          organization: project.contact.organization,
        }}
        startDate={project.startDate}
        deliveryDate={project.deliveryDate}
      />

      <ProjectMetrics
        status={project.status}
        deliveryDate={project.deliveryDate}
        milestones={project.milestones.map((m) => ({ status: m.status }))}
        budget={computeBudget(project)}
      />

      <ProjectTabs
        projectId={project.id}
        counts={{
          milestones: project.milestones.length,
          tasks: project._count.tasks,
          files: project._count.files,
          team: project.members.length,
          credentials: project._count.credentials,
          apps: project._count.apps,
          discussion: project._count.discussion,
        }}
      />

      {children}
    </div>
  );
}
