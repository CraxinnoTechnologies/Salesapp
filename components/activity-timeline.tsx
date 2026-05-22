import { listActivityForEntity } from "@/server/services/activity";

const ACTION_LABELS: Record<string, string> = {
  created: "created",
  updated: "updated",
  deleted: "deleted",
  status_changed: "changed status",
  assigned: "assigned",
  unassigned: "unassigned",
  won: "marked won",
  lost: "marked lost",
  invited: "invited",
  invite_accepted: "accepted invite",
  invite_revoked: "revoked invite",
  role_changed: "changed roles",
};

function describe(action: string, metadata: unknown): string {
  const m = (metadata as Record<string, unknown> | null) ?? {};
  switch (action) {
    case "status_changed":
      return `changed status from ${m.from} to ${m.to}`;
    case "won":
      return `marked as won`;
    case "lost":
      return `marked as lost`;
    case "assigned":
      return `assigned`;
    case "invited":
      return `invited ${m.email}`;
    default:
      return ACTION_LABELS[action] ?? action;
  }
}

export async function ActivityTimeline({
  entityType,
  entityId,
}: {
  entityType: "Lead" | "Contact" | "Quote" | "Invoice" | "Project" | "User" | "Invitation";
  entityId: string;
}): Promise<React.ReactElement> {
  const items = await listActivityForEntity(entityType, entityId);

  if (items.length === 0) {
    return <p className="text-sm text-muted-foreground">No activity yet.</p>;
  }

  return (
    <ol className="flex flex-col gap-3 text-sm">
      {items.map((item) => (
        <li key={item.id} className="flex items-start gap-3 border-l-2 border-border pl-3">
          <div className="flex-1">
            <p>
              <span className="font-medium">{item.user.name}</span>{" "}
              <span className="text-muted-foreground">{describe(item.action, item.metadata)}</span>
            </p>
            <p className="text-xs text-muted-foreground">
              {item.createdAt.toLocaleString()}
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}
