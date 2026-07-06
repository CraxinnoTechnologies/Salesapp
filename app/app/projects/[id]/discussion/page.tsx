import { Download, FileText, Link2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getServerCaller } from "@/lib/trpc-caller";
import { isAssistantConfigured } from "@/server/services/assistant";

import { deleteDiscussionEntryAction } from "./actions";
import { AskClaude } from "./ask-claude";
import { EntryForm } from "./entry-form";

export const dynamic = "force-dynamic";

export default async function ProjectDiscussionPage({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<React.ReactElement> {
  const { id: projectId } = await params;
  const trpc = await getServerCaller();
  const entries = await trpc.discussions.list({ projectId });

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
      <div className="flex flex-col gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Add to the discussion</CardTitle>
            <CardDescription>
              Keep important conversations, client links, and reference files where the project
              lives — everything here also feeds the Claude knowledge pack.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <EntryForm projectId={projectId} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Discussion ({entries.length})</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-1 p-0">
            {entries.length === 0 ? (
              <p className="px-6 pb-6 text-sm text-muted-foreground">
                Nothing here yet — post the first note above.
              </p>
            ) : (
              <ul className="divide-y">
                {entries.map((entry) => (
                  <li key={entry.id} className="flex flex-col gap-2 px-6 py-4">
                    <div className="flex items-baseline justify-between gap-3">
                      <p className="text-sm font-medium">
                        {entry.author.name ?? "Unknown"}{" "}
                        <span className="font-normal text-muted-foreground">
                          · {entry.createdAt.toLocaleString()}
                        </span>
                      </p>
                      <form
                        action={async () => {
                          "use server";
                          await deleteDiscussionEntryAction(projectId, entry.id);
                        }}
                      >
                        <button
                          type="submit"
                          className="text-xs text-muted-foreground hover:text-destructive"
                        >
                          Remove
                        </button>
                      </form>
                    </div>
                    <p className="whitespace-pre-wrap text-sm">{entry.body}</p>
                    <div className="flex flex-wrap gap-2">
                      {entry.url ? (
                        <a
                          href={entry.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs text-muted-foreground hover:text-foreground"
                        >
                          <Link2 className="size-3" aria-hidden />
                          <span className="max-w-64 truncate">{entry.url}</span>
                        </a>
                      ) : null}
                      {entry.fileName ? (
                        <a
                          href={`/api/discussion-files/${entry.id}`}
                          className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs text-muted-foreground hover:text-foreground"
                        >
                          <FileText className="size-3" aria-hidden />
                          {entry.fileName}
                          <span className="text-muted-foreground/70">
                            ({((entry.fileSize ?? 0) / 1024).toFixed(0)} KB)
                          </span>
                        </a>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-col gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Ask Claude</CardTitle>
            <CardDescription>
              Answers grounded in this project&rsquo;s data — milestones, financials, intake
              submissions, and this discussion log.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <AskClaude projectId={projectId} configured={isAssistantConfigured()} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Claude Project knowledge</CardTitle>
            <CardDescription>
              Export everything about this project as one markdown file, then upload it to your
              claude.ai Project&rsquo;s knowledge — Claude there will answer with this
              project&rsquo;s full context. Re-export after big changes to keep it fresh.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild variant="outline">
              <a href={`/api/projects/${projectId}/knowledge`} download>
                <Download className="size-3.5" aria-hidden />
                Download knowledge pack
              </a>
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
