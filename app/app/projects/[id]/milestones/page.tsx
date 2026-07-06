import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { getServerCaller } from "@/lib/trpc-caller";
import { MilestoneStatus } from "@prisma/client";

import { MilestoneForm } from "./milestone-form";
import { deleteMilestoneAction, setMilestoneStatusAction } from "./actions";

export const dynamic = "force-dynamic";

const STATUS_STYLE: Record<string, string> = {
  PENDING: "bg-muted text-muted-foreground",
  IN_PROGRESS: "bg-blue-500/10 text-blue-700 dark:text-blue-300",
  COMPLETED: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  BLOCKED: "bg-destructive/10 text-destructive",
};

const INVOICE_BADGE: Record<string, string> = {
  PAID: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  OVERDUE: "bg-destructive/10 text-destructive",
  CANCELLED: "bg-muted text-muted-foreground line-through",
};

export default async function MilestonesPage({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<React.ReactElement> {
  const { id } = await params;
  const trpc = await getServerCaller();
  const milestones = await trpc.milestones.list({ projectId: id });

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[2fr_1fr]">
      <Card>
        <CardContent className="p-0">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">Title</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Due</th>
                <th className="px-4 py-3 font-medium">Tasks</th>
                <th className="px-4 py-3 font-medium">Billing</th>
                <th className="px-4 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {milestones.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                    No milestones yet. Use the form to add one.
                  </td>
                </tr>
              ) : null}
              {milestones.map((m) => (
                <tr key={m.id}>
                  <td className="px-4 py-3 font-medium">
                    {m.title}
                    {m.description ? (
                      <p className="text-xs text-muted-foreground">{m.description}</p>
                    ) : null}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[m.status] ?? ""}`}
                    >
                      {m.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">
                    {m.dueDate?.toLocaleDateString() ?? "—"}
                  </td>
                  <td className="px-4 py-3 text-xs">{m._count.tasks}</td>
                  <td className="px-4 py-3">
                    {m.invoice ? (
                      <Link
                        href={`/invoices/${m.invoice.id}`}
                        className="inline-flex items-center gap-1.5 hover:underline"
                      >
                        <span className="font-mono text-xs">{m.invoice.invoiceNumber}</span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${INVOICE_BADGE[m.invoice.status] ?? "border text-muted-foreground"}`}
                        >
                          {m.invoice.status}
                        </span>
                      </Link>
                    ) : (
                      <Link
                        href={`/invoices/new?projectId=${id}&milestoneId=${m.id}`}
                        className="text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                      >
                        Create invoice
                      </Link>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex justify-end gap-1">
                      {m.status !== MilestoneStatus.IN_PROGRESS &&
                      m.status !== MilestoneStatus.COMPLETED ? (
                        <form
                          action={async () => {
                            "use server";
                            await setMilestoneStatusAction(id, m.id, MilestoneStatus.IN_PROGRESS);
                          }}
                        >
                          <Button type="submit" size="sm" variant="ghost">
                            Start
                          </Button>
                        </form>
                      ) : null}
                      {m.status !== MilestoneStatus.COMPLETED ? (
                        <form
                          action={async () => {
                            "use server";
                            await setMilestoneStatusAction(id, m.id, MilestoneStatus.COMPLETED);
                          }}
                        >
                          <Button type="submit" size="sm" variant="ghost">
                            Complete
                          </Button>
                        </form>
                      ) : null}
                      <form
                        action={async () => {
                          "use server";
                          await deleteMilestoneAction(id, m.id);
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

      <MilestoneForm projectId={id} />
    </div>
  );
}
