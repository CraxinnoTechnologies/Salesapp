import { ActivityTimeline } from "@/components/activity-timeline";
import { FinancialsCard } from "@/components/projects/financials-card";
import { MilestonesPreview } from "@/components/projects/milestones-preview";
import { TeamPreview } from "@/components/projects/team-preview";
import { Card } from "@/components/ui/card";
import { getServerCaller } from "@/lib/trpc-caller";

import { loadProject } from "./_load";
import { ProjectForm } from "../project-form";

// Project Overview tab. Layout above already renders the Hero + Metrics +
// animated underline tabs. This page owns the 2-column content grid:
//
//   ┌─────────────────────────┬──────────────────────┐
//   │ DetailsForm             │ Activity timeline    │
//   │ MilestonesPreview       │ Team preview         │
//   └─────────────────────────┴──────────────────────┘
//
// MilestonesPreview / TeamPreview are inline previews; full management lives
// on the /milestones and /team tabs respectively. Activity is fetched via
// tRPC (companyProcedure binds tenant context — required for the Activity
// table).

export default async function ProjectOverviewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<React.ReactElement> {
  const { id } = await params;
  const trpc = await getServerCaller();
  // loadProject is React.cache'd — the parent layout already fetched it for
  // this same request, so this is an in-memory dedupe, not a second DB hit.
  const [project, contacts, activity] = await Promise.all([
    loadProject(id),
    trpc.contacts.list(),
    trpc.activity.listForEntity({ entityType: "Project", entityId: id }),
  ]);

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
      <div className="flex flex-col gap-6">
        <Card className="p-6">
          <div className="mb-5 flex flex-col gap-1">
            <h2 className="text-sm font-semibold">Project details</h2>
            <p className="text-xs text-muted-foreground">
              General settings for this project.
            </p>
          </div>
          <ProjectForm
            contacts={contacts.map((c) => ({
              id: c.id,
              label: c.organization ? `${c.name} · ${c.organization}` : c.name,
            }))}
            initial={{
              id: project.id,
              name: project.name,
              contactId: project.contactId,
              description: project.description,
              status: project.status,
              startDate: project.startDate?.toISOString().slice(0, 10) ?? null,
              deliveryDate: project.deliveryDate?.toISOString().slice(0, 10) ?? null,
            }}
          />
        </Card>

        <MilestonesPreview
          projectId={project.id}
          milestones={project.milestones.map((m) => ({
            id: m.id,
            title: m.title,
            status: m.status,
            dueDate: m.dueDate,
          }))}
        />

        <FinancialsCard
          projectId={project.id}
          quotes={project.linkedQuotes.map((q) => ({
            id: q.id,
            number: q.quoteNumber,
            status: q.status,
            total: q.total,
            currency: q.currency,
          }))}
          invoices={project.linkedInvoices.map((inv) => ({
            id: inv.id,
            number: inv.invoiceNumber,
            status: inv.status,
            total: inv.total,
            currency: inv.currency,
          }))}
        />
      </div>

      <div className="flex flex-col gap-6">
        <Card className="p-6">
          <h2 className="mb-4 text-sm font-semibold">Activity</h2>
          <ActivityTimeline items={activity} />
        </Card>

        <TeamPreview projectId={project.id} members={project.members} />
      </div>
    </div>
  );
}
