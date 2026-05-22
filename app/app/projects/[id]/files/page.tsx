import { Card, CardContent } from "@/components/ui/card";
import { getServerCaller } from "@/lib/trpc-caller";
import { isR2Configured } from "@/lib/storage/r2";

export const dynamic = "force-dynamic";

export default async function ProjectFilesPage({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<React.ReactElement> {
  const { id } = await params;
  const trpc = await getServerCaller();
  const files = await trpc.projectFiles.list({ projectId: id });
  const r2Ready = isR2Configured();

  return (
    <div className="flex flex-col gap-4">
      {!r2Ready ? (
        <div className="rounded-md border bg-muted p-4 text-sm text-muted-foreground">
          File uploads aren&rsquo;t configured yet. Set the <code className="font-mono">R2_*</code>{" "}
          env vars in <code className="font-mono">.env.local</code> to enable Cloudflare R2.
        </div>
      ) : null}

      <Card>
        <CardContent className="p-0">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">Name</th>
                <th className="px-4 py-3 font-medium">Size</th>
                <th className="px-4 py-3 font-medium">Uploaded</th>
                <th className="px-4 py-3 font-medium">Client visible</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {files.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-muted-foreground">
                    No files uploaded yet.
                  </td>
                </tr>
              ) : null}
              {files.map((f) => (
                <tr key={f.id}>
                  <td className="px-4 py-3 font-medium">{f.name}</td>
                  <td className="px-4 py-3 text-xs">{(f.size / 1024).toFixed(1)} KB</td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">
                    {f.uploadedBy.name} · {f.uploadedAt.toLocaleString()}
                  </td>
                  <td className="px-4 py-3 text-xs">{f.visibleToClient ? "Yes" : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
