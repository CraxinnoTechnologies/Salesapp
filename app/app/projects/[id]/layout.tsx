import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { getServerCaller } from "@/lib/trpc-caller";

import { ProjectTabs } from "./project-tabs";

export const dynamic = "force-dynamic";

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
      <header className="flex flex-col gap-1">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Project
        </p>
        <h1 className="text-2xl font-semibold tracking-tight">{project.name}</h1>
        <p className="text-sm text-muted-foreground">
          {project.status} ·{" "}
          <Link href={`/contacts/${project.contact.id}`} className="hover:underline">
            {project.contact.name}
          </Link>
          {project.quote ? (
            <>
              {" "}
              · from quote{" "}
              <Link
                href={`/quotes/${project.quote.id}`}
                className="font-mono text-xs hover:underline"
              >
                {project.quote.quoteNumber}
              </Link>
            </>
          ) : null}
        </p>
      </header>

      <ProjectTabs projectId={project.id} />

      {children}
    </div>
  );
}
