import { notFound } from "next/navigation";

import { getServerCaller } from "@/lib/trpc-caller";
import type { IntakeSubmission } from "@/lib/intake/app-store-intake";
import { ProjectAppStatus } from "@prisma/client";

import { IntakeForm } from "./intake-form";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ token: string }>;
}): Promise<{ title: string }> {
  const { token } = await params;
  try {
    const trpc = await getServerCaller();
    const app = await trpc.projectApps.publicGet({ token });
    return { title: `${app.name} — App Store Intake` };
  } catch {
    return { title: "App Store Intake" };
  }
}

export default async function IntakePage({
  params,
}: {
  params: Promise<{ token: string }>;
}): Promise<React.ReactElement> {
  const { token } = await params;

  const trpc = await getServerCaller();
  let app: Awaited<ReturnType<typeof trpc.projectApps.publicGet>>;
  try {
    app = await trpc.projectApps.publicGet({ token });
  } catch {
    notFound();
  }

  if (app.status === ProjectAppStatus.COMPLETED) {
    return (
      <main className="mx-auto flex w-full max-w-xl flex-col gap-4 px-6 py-24 text-center">
        <p className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
          {app.project.company.name} · App Store Submission Intake
        </p>
        <h1 className="text-2xl font-semibold tracking-tight">{app.name}</h1>
        <div className="rounded-xl border bg-card p-6 text-sm text-muted-foreground">
          This intake has been finalised and submitted to the store — the form is locked. If
          something needs to change, contact your project team.
        </div>
      </main>
    );
  }

  return (
    <IntakeForm
      token={token}
      initial={(app.formData ?? {}) as IntakeSubmission}
      app={{
        name: app.name,
        companyName: app.project.company.name,
        projectName: app.project.name,
        platform: app.platform === "IOS" ? "iOS" : "Android",
      }}
    />
  );
}
