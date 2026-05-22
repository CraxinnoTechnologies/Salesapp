import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { getServerCaller } from "@/lib/trpc-caller";
import { TaskStatus } from "@prisma/client";

import { TaskForm } from "./task-form";
import { deleteTaskAction, setTaskStatusAction } from "./actions";

export const dynamic = "force-dynamic";

const STATUS_STYLE: Record<string, string> = {
  TODO: "bg-muted text-muted-foreground",
  IN_PROGRESS: "bg-blue-500/10 text-blue-700 dark:text-blue-300",
  DONE: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  BLOCKED: "bg-destructive/10 text-destructive",
};

export default async function TasksPage({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<React.ReactElement> {
  const { id } = await params;
  const trpc = await getServerCaller();
  const [tasks, milestones, members] = await Promise.all([
    trpc.tasks.list({ projectId: id }),
    trpc.milestones.list({ projectId: id }),
    trpc.team.listMembers(),
  ]);

  const memberById = new Map(members.map((m) => [m.id, m.name]));
  const milestoneById = new Map(milestones.map((m) => [m.id, m.title]));

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[2fr_1fr]">
      <Card>
        <CardContent className="p-0">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">Task</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Assignee</th>
                <th className="px-4 py-3 font-medium">Milestone</th>
                <th className="px-4 py-3 font-medium">Due</th>
                <th className="px-4 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {tasks.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                    No tasks yet.
                  </td>
                </tr>
              ) : null}
              {tasks.map((t) => (
                <tr key={t.id}>
                  <td className="px-4 py-3 font-medium">{t.title}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[t.status] ?? ""}`}
                    >
                      {t.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">
                    {t.assigneeId ? memberById.get(t.assigneeId) ?? "—" : "—"}
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">
                    {t.milestoneId ? milestoneById.get(t.milestoneId) ?? "—" : "—"}
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">
                    {t.dueDate?.toLocaleDateString() ?? "—"}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex justify-end gap-1">
                      {t.status !== TaskStatus.DONE ? (
                        <form
                          action={async () => {
                            "use server";
                            await setTaskStatusAction(id, t.id, TaskStatus.DONE);
                          }}
                        >
                          <Button type="submit" size="sm" variant="ghost">
                            Done
                          </Button>
                        </form>
                      ) : null}
                      {t.status === TaskStatus.TODO ? (
                        <form
                          action={async () => {
                            "use server";
                            await setTaskStatusAction(id, t.id, TaskStatus.IN_PROGRESS);
                          }}
                        >
                          <Button type="submit" size="sm" variant="ghost">
                            Start
                          </Button>
                        </form>
                      ) : null}
                      <form
                        action={async () => {
                          "use server";
                          await deleteTaskAction(id, t.id);
                        }}
                      >
                        <Button type="submit" size="sm" variant="ghost">
                          Delete
                        </Button>
                      </form>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <TaskForm
        projectId={id}
        members={members.map((m) => ({ id: m.id, label: m.name }))}
        milestones={milestones.map((m) => ({ id: m.id, title: m.title }))}
      />
    </div>
  );
}
