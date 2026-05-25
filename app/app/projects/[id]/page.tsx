import { ActivityTimeline } from "@/components/activity-timeline";
import { getServerCaller } from "@/lib/trpc-caller";

import { ProjectForm } from "../project-form";

export const dynamic = "force-dynamic";

export default async function ProjectOverviewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<React.ReactElement> {
  const { id } = await params;
  const trpc = await getServerCaller();
  const [project, contacts, activity] = await Promise.all([
    trpc.projects.get({ id }),
    trpc.contacts.list(),
    trpc.activity.listForEntity({ entityType: "Project", entityId: id }),
  ]);

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-[2fr_1fr]">
      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          Details
        </h2>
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
      </section>
      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          Activity
        </h2>
        <ActivityTimeline items={activity} />
      </section>
    </div>
  );
}
