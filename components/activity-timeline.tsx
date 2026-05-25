// Presentational only. The parent server component fetches via tRPC (which
// binds tenant context inside companyProcedure) and passes items down. Keeping
// this component free of data access avoids the TenantContextError trap where
// a server component would otherwise call db.activity.* without a tenant
// context bound by an enclosing tRPC procedure.

export type ActivityItem = {
  id: string;
  action: string;
  metadata: unknown;
  createdAt: Date;
  user: { id: string; name: string | null; email: string };
};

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

export function ActivityTimeline({
  items,
}: {
  items: ActivityItem[];
}): React.ReactElement {
  if (items.length === 0) {
    return <p className="text-sm text-muted-foreground">No activity yet.</p>;
  }

  return (
    <ol className="flex flex-col gap-3 text-sm">
      {items.map((item) => (
        <li key={item.id} className="flex items-start gap-3 border-l-2 border-border pl-3">
          <div className="flex-1">
            <p>
              <span className="font-medium">{item.user.name ?? item.user.email}</span>{" "}
              <span className="text-muted-foreground">{describe(item.action, item.metadata)}</span>
            </p>
            <p className="text-xs text-muted-foreground">{item.createdAt.toLocaleString()}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}
