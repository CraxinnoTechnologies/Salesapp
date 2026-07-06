// Scoped skeleton for switching tabs inside a project (overview, tasks,
// milestones, files, updates, team, credentials). Without this, tab clicks
// fall back to the app-level boundary and the whole project header flashes.

export default function ProjectSectionLoading(): React.ReactElement {
  return (
    <div className="flex flex-col gap-4">
      <div className="h-7 w-40 animate-pulse rounded-md bg-muted" />
      <div className="flex flex-col gap-3">
        <div className="h-12 animate-pulse rounded-md bg-muted" />
        <div className="h-12 animate-pulse rounded-md bg-muted" />
        <div className="h-12 animate-pulse rounded-md bg-muted" />
      </div>
    </div>
  );
}
