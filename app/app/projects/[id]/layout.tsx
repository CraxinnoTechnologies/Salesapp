import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { ProjectHero } from "@/components/projects/project-hero";
import { ProjectMetrics } from "@/components/projects/project-metrics";
import { getServerCaller } from "@/lib/trpc-caller";

import { ProjectTabs } from "./project-tabs";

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
  const trpc = await getServerCaller();

  let project: Awaited<ReturnType<typeof trpc.projects.get>>;
  try {
    project = await trpc.projects.get({ id });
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
        startDate={project.startDate}
        deliveryDate={project.deliveryDate}
        milestones={project.milestones.map((m) => ({ status: m.status }))}
        quote={project.quote ? { total: project.quote.total, currency: project.quote.currency } : null}
      />

      <ProjectTabs
        projectId={project.id}
        counts={{
          milestones: project.milestones.length,
          tasks: project._count.tasks,
          files: project._count.files,
          team: project.members.length,
          credentials: project._count.credentials,
        }}
      />

      {children}
    </div>
  );
}
