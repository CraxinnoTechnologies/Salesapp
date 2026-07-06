import { Download, FileText } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { AttachmentParent } from "@/server/services/attachments";

import { deleteAttachmentAction } from "./actions";
import { AttachmentUploadForm } from "./upload-form";

type AttachmentRow = {
  id: string;
  name: string;
  size: number;
  mimeType: string;
  uploadedAt: Date;
  uploadedBy: { id: string; name: string | null };
};

function formatSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

export function AttachmentPanel({
  parent,
  attachments,
  revalidate,
}: {
  parent: AttachmentParent;
  attachments: AttachmentRow[];
  revalidate: string;
}): React.ReactElement {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Attachments ({attachments.length})</CardTitle>
        <CardDescription>
          Reference files from the client — briefs, signed copies, call notes.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <AttachmentUploadForm parent={parent} revalidate={revalidate} />

        {attachments.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nothing attached yet.</p>
        ) : (
          <ul className="divide-y rounded-md border">
            {attachments.map((file) => (
              <li key={file.id} className="flex items-center gap-3 px-3 py-2.5">
                <FileText className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{file.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatSize(file.size)} · {file.uploadedBy.name ?? "Unknown"} ·{" "}
                    {file.uploadedAt.toLocaleDateString()}
                  </p>
                </div>
                <Button asChild variant="ghost" size="sm">
                  <a href={`/api/attachments/${file.id}`} download>
                    <Download className="size-3.5" aria-hidden />
                    Download
                  </a>
                </Button>
                <form
                  action={async () => {
                    "use server";
                    await deleteAttachmentAction(file.id, revalidate);
                  }}
                >
                  <Button type="submit" variant="ghost" size="sm" className="text-destructive">
                    Remove
                  </Button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
