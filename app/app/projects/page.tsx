import Link from "next/link";

import { EmptyStateRow } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { getServerCaller } from "@/lib/trpc-caller";
import { ProjectStatus } from "@prisma/client";

export const dynamic = "force-dynamic";

const STATUS_STYLE: Record<string, string> = {
  ACTIVE: "bg-blue-500/10 text-blue-700 dark:text-blue-300",
  ON_HOLD: "bg-amber-500/10 text-amber-700 dark:text-amber-300",
  COMPLETED: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  CANCELLED: "bg-muted text-muted-foreground line-through",
};

export default async function ProjectsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}): Promise<React.ReactElement> {
  // searchParams unwrap and tRPC caller setup are independent — parallelize so
  // the route's only sequential await is the actual list query.
  const [sp, trpc] = await Promise.all([searchParams, getServerCaller()]);
  const status = (Object.values(ProjectStatus) as string[]).includes(sp.status ?? "")
    ? (sp.status as ProjectStatus)
    : undefined;
  const projects = await trpc.projects.list({ status });

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Projects</h1>
          <p className="text-sm text-muted-foreground">{projects.length} total</p>
        </div>
        <Button asChild>
          <Link href="/projects/new">New project</Link>
        </Button>
      </div>

      <Card>
        <CardContent className="p-0">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">Name</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Contact</th>
                <th className="px-4 py-3 font-medium">Milestones</th>
                <th className="px-4 py-3 font-medium">Team</th>
                <th className="px-4 py-3 font-medium">Delivery</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {projects.length === 0 ? (
                <EmptyStateRow
                  colSpan={6}
                  title="No projects yet"
                  body="Projects organise the delivery side — milestones, tasks, credentials, and a client-visible view. You can also auto-create one from an accepted quote."
                  cta={{ label: "New project", href: "/projects/new" }}
                />
              ) : null}
              {projects.map((p) => (
                <tr key={p.id} className="hover:bg-muted/30">
                  <td className="px-4 py-3 font-medium">
                    <Link href={`/projects/${p.id}`} className="hover:underline">
                      {p.name}
                    </Link>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[p.status] ?? ""}`}
                    >
                      {p.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs">
                    {p.contact.name}
                    {p.contact.organization ? (
                      <span className="text-muted-foreground"> · {p.contact.organization}</span>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 text-xs">{p._count.milestones}</td>
                  <td className="px-4 py-3 text-xs">{p._count.members}</td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">
                    {p.deliveryDate?.toLocaleDateString() ?? "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
