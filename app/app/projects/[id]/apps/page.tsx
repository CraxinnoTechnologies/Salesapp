import { ExternalLink, Store } from "lucide-react";

import { CopyButton } from "@/components/copy-button";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  APP_STORE_INTAKE,
  missingRequiredFields,
  type IntakeSubmission,
} from "@/lib/intake/app-store-intake";
import { getServerCaller } from "@/lib/trpc-caller";
import { ProjectAppStatus } from "@prisma/client";

import { deleteAppAction, regenerateAppLinkAction, setAppStatusAction } from "./actions";
import { AddAppForm } from "./add-app-form";
import { StoreLinkForm } from "./store-link-form";

export const dynamic = "force-dynamic";

const statusBadge: Record<ProjectAppStatus, { label: string; classes: string }> = {
  PENDING: { label: "Awaiting client info", classes: "border text-muted-foreground" },
  SUBMITTED: { label: "Info received", classes: "bg-secondary text-secondary-foreground" },
  COMPLETED: { label: "Live on store", classes: "bg-secondary text-secondary-foreground" },
};

function intakeUrl(token: string): string {
  const root = process.env.NEXT_PUBLIC_ROOT_DOMAIN ?? "localhost";
  const isLocal = process.env.NODE_ENV !== "production";
  return `${isLocal ? "http" : "https"}://${root}${isLocal ? ":3000" : ""}/intake/${token}`;
}

export default async function ProjectAppsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<React.ReactElement> {
  const { id: projectId } = await params;
  const trpc = await getServerCaller();
  const apps = await trpc.projectApps.list({ projectId });

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle>Add an app</CardTitle>
          <CardDescription>
            Each app gets its own intake form. Share its link with the client — everything they
            submit lands here for the team to publish from.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <AddAppForm projectId={projectId} />
        </CardContent>
      </Card>

      {apps.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">
          No apps yet — add the first one above.
        </p>
      ) : null}

      {apps.map((app) => {
        const badge = statusBadge[app.status];
        const data = (app.formData ?? {}) as IntakeSubmission;
        const answered = Object.keys(data).length;
        const missing = missingRequiredFields(data);
        const url = app.shareToken ? intakeUrl(app.shareToken) : null;

        return (
          <Card key={app.id}>
            <CardHeader>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <CardTitle>{app.name}</CardTitle>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${badge.classes}`}>
                      {badge.label}
                    </span>
                  </div>
                  <CardDescription>
                    {app.platform === "IOS" ? "iOS — App Store" : "Android — Play Store"}
                    {app.submittedAt
                      ? ` · last client submission ${app.submittedAt.toLocaleDateString()}`
                      : " · nothing submitted yet"}
                  </CardDescription>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {app.storeUrl ? (
                    <Button asChild size="sm">
                      <a href={app.storeUrl} target="_blank" rel="noreferrer">
                        <Store className="size-3.5" aria-hidden />
                        {app.platform === "IOS" ? "App Store" : "Play Store"}
                      </a>
                    </Button>
                  ) : null}
                  {url ? (
                    <>
                      <CopyButton value={url} label="Copy client link" />
                      <Button asChild variant="outline" size="sm">
                        <a href={url} target="_blank" rel="noreferrer">
                          <ExternalLink className="size-3.5" aria-hidden />
                          Preview
                        </a>
                      </Button>
                    </>
                  ) : null}
                  {app.status !== ProjectAppStatus.COMPLETED ? (
                    <form
                      action={async () => {
                        "use server";
                        await setAppStatusAction(projectId, app.id, ProjectAppStatus.COMPLETED);
                      }}
                    >
                      <Button type="submit" variant="outline" size="sm">
                        Mark live
                      </Button>
                    </form>
                  ) : (
                    <form
                      action={async () => {
                        "use server";
                        await setAppStatusAction(projectId, app.id, ProjectAppStatus.SUBMITTED);
                      }}
                    >
                      <Button type="submit" variant="outline" size="sm">
                        Reopen intake
                      </Button>
                    </form>
                  )}
                </div>
              </div>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              {url ? (
                <p className="break-all font-mono text-xs text-muted-foreground">{url}</p>
              ) : null}

              <StoreLinkForm
                projectId={projectId}
                appId={app.id}
                platform={app.platform}
                initialUrl={app.storeUrl}
              />

              {answered > 0 ? (
                <details className="rounded-lg border">
                  <summary className="cursor-pointer px-4 py-3 text-sm font-medium">
                    View submission — {answered} answer{answered === 1 ? "" : "s"}
                    {missing.length > 0 ? (
                      <span className="text-muted-foreground">
                        {" "}
                        · {missing.length} required field{missing.length === 1 ? "" : "s"} missing
                      </span>
                    ) : (
                      <span className="text-muted-foreground"> · all required fields present</span>
                    )}
                  </summary>
                  <div className="flex flex-col gap-5 border-t px-4 py-4">
                    {APP_STORE_INTAKE.map((section) => {
                      const rows = section.fields.filter((f) => data[f.key] != null);
                      if (rows.length === 0) return null;
                      return (
                        <div key={section.id}>
                          <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                            {section.title}
                          </h4>
                          <dl className="grid grid-cols-1 gap-x-6 gap-y-2 md:grid-cols-2">
                            {rows.map((f) => {
                              const v = data[f.key];
                              return (
                                <div key={f.key} className="text-sm">
                                  <dt className="text-muted-foreground">{f.label}</dt>
                                  <dd className="whitespace-pre-wrap break-words">
                                    {Array.isArray(v) ? v.join(", ") : v}
                                  </dd>
                                </div>
                              );
                            })}
                          </dl>
                        </div>
                      );
                    })}
                  </div>
                </details>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Send the client link above — submissions will appear here.
                </p>
              )}

              <div className="flex flex-wrap gap-2">
                <form
                  action={async () => {
                    "use server";
                    await regenerateAppLinkAction(projectId, app.id);
                  }}
                >
                  <Button type="submit" variant="ghost" size="sm">
                    Regenerate link
                  </Button>
                </form>
                <form
                  action={async () => {
                    "use server";
                    await deleteAppAction(projectId, app.id);
                  }}
                >
                  <Button type="submit" variant="ghost" size="sm" className="text-destructive">
                    Delete app
                  </Button>
                </form>
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
