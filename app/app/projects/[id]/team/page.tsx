import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { getServerCaller } from "@/lib/trpc-caller";

import { MemberForm } from "./member-form";
import { removeMemberAction } from "./actions";

export const dynamic = "force-dynamic";

export default async function ProjectTeamPage({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<React.ReactElement> {
  const { id } = await params;
  const trpc = await getServerCaller();
  const [project, members] = await Promise.all([
    trpc.projects.get({ id }),
    trpc.team.listMembers(),
  ]);

  const onProjectIds = new Set(project.members.map((m) => m.userId));
  const candidates = members.filter((m) => !onProjectIds.has(m.id));

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[2fr_1fr]">
      <Card>
        <CardContent className="p-0">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">Name</th>
                <th className="px-4 py-3 font-medium">Role on project</th>
                <th className="px-4 py-3 font-medium">Workspace role</th>
                <th className="px-4 py-3 font-medium">Added</th>
                <th className="px-4 py-3 font-medium" />
              </tr>
            </thead>
            <tbody className="divide-y">
              {project.members.map((m) => (
                <tr key={m.id}>
                  <td className="px-4 py-3 font-medium">
                    {m.user.name}{" "}
                    <span className="text-xs text-muted-foreground">{m.user.email}</span>
                  </td>
                  <td className="px-4 py-3 text-xs">{m.role ?? "—"}</td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">
                    {m.user.roles.join(", ")}
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">
                    {m.addedAt.toLocaleDateString()}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <form
                      action={async () => {
                        "use server";
                        await removeMemberAction(id, m.userId);
                      }}
                    >
                      <Button type="submit" size="sm" variant="ghost">
                        Remove
                      </Button>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <MemberForm
        projectId={id}
        members={candidates.map((m) => ({ id: m.id, label: `${m.name} (${m.roles.join(", ")})` }))}
      />
    </div>
  );
}
