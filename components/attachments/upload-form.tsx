"use client";

import { useActionState, useRef } from "react";
import { Paperclip } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useSuccessToast } from "@/components/toast-listener";
import type { AttachmentParent } from "@/server/services/attachments";

import { uploadAttachmentAction, type UploadAttachmentState } from "./actions";

export function AttachmentUploadForm({
  parent,
  revalidate,
}: {
  parent: AttachmentParent;
  revalidate: string;
}): React.ReactElement {
  const action = uploadAttachmentAction.bind(null, parent, revalidate);
  const [state, formAction, pending] = useActionState<UploadAttachmentState, FormData>(
    action,
    null,
  );
  const fileRef = useRef<HTMLInputElement>(null);
  useSuccessToast(state?.ok ? state : null, "File attached");
  if (state?.ok && fileRef.current) fileRef.current.value = "";

  return (
    <form action={formAction} className="flex flex-wrap items-center gap-2">
      <input
        ref={fileRef}
        type="file"
        name="file"
        required
        className="max-w-72 flex-1 text-sm text-muted-foreground file:mr-3 file:rounded-md file:border file:border-input file:bg-transparent file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-foreground hover:file:bg-muted"
      />
      <Button type="submit" variant="outline" size="sm" disabled={pending}>
        <Paperclip className="size-3.5" aria-hidden />
        {pending ? "Uploading…" : "Attach"}
      </Button>
      {state?.error ? <p className="w-full text-sm text-destructive">{state.error}</p> : null}
    </form>
  );
}
