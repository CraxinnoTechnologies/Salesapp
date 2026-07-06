import { FileText, Link2 } from "lucide-react";
import { notFound } from "next/navigation";

import { Card, CardContent } from "@/components/ui/card";
import { getServerCaller } from "@/lib/trpc-caller";

export const dynamic = "force-dynamic";

export default async function ClientProjectPage({
  params,
}: {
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

  const [updates, files] = await Promise.all([
    trpc.projectUpdates.list({ projectId: id }),
    trpc.projectFiles.list({ projectId: id }),
  ]);

  return (
    <div className="flex flex-col gap-8">
      <header>
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Project</p>
        <h1 className="text-2xl font-semibold tracking-tight">{project.name}</h1>
        <p className="text-sm text-muted-foreground">{project.status}</p>
      </header>

      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          Milestones
        </h2>
        <Card>
          <CardContent className="p-0">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">Title</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Due</th>
                  <th className="px-4 py-3 font-medium">Completed</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {project.milestones.map((m) => (
                  <tr key={m.id}>
                    <td className="px-4 py-3">{m.title}</td>
                    <td className="px-4 py-3 text-xs">{m.status}</td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      {m.dueDate?.toLocaleDateString() ?? "—"}
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      {m.completedAt?.toLocaleDateString() ?? "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          Updates
        </h2>
        <div className="flex flex-col gap-3">
          {updates.length === 0 ? (
            <p className="text-sm text-muted-foreground">No updates posted yet.</p>
          ) : null}
          {updates.map((u) => (
            <Card key={u.id}>
              <CardContent className="p-4">
                <p className="font-medium">{u.title}</p>
                <p className="text-xs text-muted-foreground">
                  {u.author.name} · {u.postedAt.toLocaleString()}
                </p>
                <p className="mt-2 whitespace-pre-wrap text-sm">{u.body}</p>
                {u.url || u.fileName ? (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {u.url ? (
                      <a
                        href={u.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs text-muted-foreground hover:text-foreground"
                      >
                        <Link2 className="size-3" aria-hidden />
                        <span className="max-w-64 truncate">{u.url}</span>
                      </a>
                    ) : null}
                    {u.fileName ? (
                      <a
                        href={`/api/update-files/${u.id}`}
                        className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs text-muted-foreground hover:text-foreground"
                      >
                        <FileText className="size-3" aria-hidden />
                        {u.fileName}
                      </a>
                    ) : null}
                  </div>
                ) : null}
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      {files.length > 0 ? (
        <section className="flex flex-col gap-3">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            Files
          </h2>
          <Card>
            <CardContent className="p-0">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 text-left text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 font-medium">Name</th>
                    <th className="px-4 py-3 font-medium">Size</th>
                    <th className="px-4 py-3 font-medium">Uploaded</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {files.map((f) => (
                    <tr key={f.id}>
                      <td className="px-4 py-3">{f.name}</td>
                      <td className="px-4 py-3 text-xs">{(f.size / 1024).toFixed(1)} KB</td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        {f.uploadedAt.toLocaleDateString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </section>
      ) : null}
    </div>
  );
}
