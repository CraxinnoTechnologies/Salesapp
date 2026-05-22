export default function ReservedSubdomainPage(): React.ReactElement {
  return (
    <section className="mx-auto flex w-full max-w-md flex-col gap-3 px-6 py-24 text-center">
      <h1 className="text-2xl font-semibold tracking-tight">Workspace not found</h1>
      <p className="text-sm text-muted-foreground">
        This subdomain isn&rsquo;t available. Check the URL or visit the
        marketing site to create a new workspace.
      </p>
    </section>
  );
}
