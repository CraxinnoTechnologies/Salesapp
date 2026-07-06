import { FileText, Link2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { getServerCaller } from "@/lib/trpc-caller";

import { ProjectUpdateForm } from "./update-form";
import { deleteProjectUpdateAction } from "./actions";

export const dynamic = "force-dynamic";

export default async function ProjectUpdatesPage({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<React.ReactElement> {
  const { id } = await params;
  const trpc = await getServerCaller();
  const updates = await trpc.projectUpdates.list({ projectId: id });

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[2fr_1fr]">
      <div className="flex flex-col gap-3">
        {updates.length === 0 ? (
          <Card>
            <CardContent className="p-6 text-sm text-muted-foreground">
              No updates yet.
            </CardContent>
          </Card>
        ) : null}
        {updates.map((u) => (
          <Card key={u.id}>
            <CardContent className="flex flex-col gap-2 p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-medium">{u.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {u.author.name} · {u.postedAt.toLocaleString()}
                    {u.visibleToClient ? " · visible to client" : ""}
                  </p>
                </div>
                <form
                  action={async () => {
                    "use server";
                    await deleteProjectUpdateAction(id, u.id);
                  }}
                >
                  <Button type="submit" size="sm" variant="ghost">
                    Delete
                  </Button>
                </form>
              </div>
              <p className="whitespace-pre-wrap text-sm">{u.body}</p>
              {u.url || u.fileName ? (
                <div className="flex flex-wrap gap-2">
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
                      <span className="text-muted-foreground/70">
                        ({((u.fileSize ?? 0) / 1024).toFixed(0)} KB)
                      </span>
                    </a>
                  ) : null}
                </div>
              ) : null}
            </CardContent>
          </Card>
        ))}
      </div>
      <ProjectUpdateForm projectId={id} />
    </div>
  );
}
