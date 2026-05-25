import { Plus, Users } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Role } from "@prisma/client";

// Inline preview of a project's team. Invite + manage live on the dedicated
// /team tab — this card is read-only.

function initials(name: string | null, email: string): string {
  const source = name?.trim() || email;
  const parts = source.split(/\s+|@/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || "?";
}

function primaryRoleBadge(roles: Role[]): string {
  if (roles.includes(Role.COMPANY_ADMIN)) return "Admin";
  if (roles.includes(Role.MANAGER)) return "Manager";
  if (roles.includes(Role.SALES_REP)) return "Sales";
  if (roles.includes(Role.TEAM_MEMBER)) return "Member";
  if (roles.includes(Role.CLIENT)) return "Client";
  return roles[0] ?? "—";
}

export type TeamPreviewProps = {
  projectId: string;
  members: Array<{
    user: {
      id: string;
      name: string | null;
      email: string;
      roles: Role[];
    };
    role: string | null;
  }>;
};

export function TeamPreview({ projectId, members }: TeamPreviewProps): React.ReactElement {
  return (
    <Card className="flex flex-col">
      <header className="flex items-start justify-between gap-3 border-b border-border p-5 pb-4">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <Users size={14} strokeWidth={2} />
          Team
          <span className="rounded-full bg-muted px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-muted-foreground">
            {members.length}
          </span>
        </div>
        <Button asChild variant="ghost" size="sm">
          <Link href={`/projects/${projectId}/team`}>
            <Plus size={14} strokeWidth={2} />
            Invite
          </Link>
        </Button>
      </header>

      {members.length === 0 ? (
        <div className="p-6 text-sm text-muted-foreground">
          No one assigned to this project yet.{" "}
          <Link
            href={`/projects/${projectId}/team`}
            className="font-medium text-foreground hover:underline"
          >
            Add a member.
          </Link>
        </div>
      ) : (
        <ul className="divide-y divide-border">
          {members.map((m) => (
            <li key={m.user.id} className="flex items-center gap-3 px-5 py-3">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium tabular-nums text-foreground">
                {initials(m.user.name, m.user.email)}
              </span>
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm font-medium">
                  {m.user.name ?? m.user.email}
                </span>
                <span className="truncate text-xs text-muted-foreground">
                  {m.role ?? primaryRoleBadge(m.user.roles)}
                </span>
              </div>
              <span className="rounded-md border border-border bg-muted/40 px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                {primaryRoleBadge(m.user.roles)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
