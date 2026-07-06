"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useSuccessToast } from "@/components/toast-listener";

import { setStoreUrlAction, type AppActionState } from "./actions";

export function StoreLinkForm({
  projectId,
  appId,
  platform,
  initialUrl,
}: {
  projectId: string;
  appId: string;
  platform: "IOS" | "ANDROID";
  initialUrl: string | null;
}): React.ReactElement {
  const action = setStoreUrlAction.bind(null, projectId, appId);
  const [state, formAction, pending] = useActionState<AppActionState, FormData>(action, null);
  useSuccessToast(state?.ok ? state : null, "Store link saved");

  const storeName = platform === "IOS" ? "App Store" : "Play Store";
  const placeholder =
    platform === "IOS"
      ? "https://apps.apple.com/app/id…"
      : "https://play.google.com/store/apps/details?id=…";

  return (
    <form action={formAction} className="flex flex-wrap items-center gap-2">
      <Input
        name="storeUrl"
        defaultValue={initialUrl ?? ""}
        placeholder={placeholder}
        aria-label={`${storeName} link`}
        className="max-w-md flex-1 font-mono text-xs"
      />
      <Button type="submit" variant="outline" size="sm" disabled={pending}>
        {pending ? "Saving…" : initialUrl ? "Update link" : `Save ${storeName} link`}
      </Button>
      {state?.error ? <p className="w-full text-sm text-destructive">{state.error}</p> : null}
    </form>
  );
}
