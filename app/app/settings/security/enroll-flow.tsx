"use client";

import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  beginEnrollAction,
  confirmEnrollAction,
  type ConfirmState,
  type EnrollState,
} from "./actions";

export function EnrollFlow(): React.ReactElement {
  const router = useRouter();
  const [state, setState] = useState<EnrollState>({ kind: "idle" });
  const [isPending, startTransition] = useTransition();
  const [confirmState, confirmAction, confirmPending] = useActionState<
    ConfirmState,
    FormData
  >(confirmEnrollAction, null);

  const onBegin = () => {
    startTransition(async () => {
      const next = await beginEnrollAction();
      setState(next);
    });
  };

  // Confirm action returns null on success; refresh so the parent SSR reflects enrolled state.
  if (confirmState === null && state.kind === "enrolling" && confirmPending === false) {
    // intentional no-op; the parent revalidatePath handles it
  }

  if (state.kind === "idle") {
    return (
      <div className="flex flex-col gap-3 rounded-md border p-6">
        <p className="text-sm">
          Add a second factor (TOTP) to step-up before viewing project credentials.
        </p>
        <Button onClick={onBegin} disabled={isPending}>
          {isPending ? "Starting…" : "Start enrollment"}
        </Button>
      </div>
    );
  }

  if (state.kind === "error") {
    return (
      <div className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
        {state.message}
      </div>
    );
  }

  return (
    <form action={confirmAction} className="flex flex-col gap-5 rounded-md border p-6">
      <div className="grid grid-cols-1 gap-6 md:grid-cols-[auto_1fr]">
        {/* Inline data-URI QR — next/image can't optimize it. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={state.qrDataUrl}
          alt="Scan with your authenticator app"
          className="size-44 rounded border bg-white p-2"
        />
        <div className="flex flex-col gap-2 text-sm">
          <p className="font-medium">Scan this QR with Google Authenticator, 1Password, Authy, etc.</p>
          <p className="text-muted-foreground">
            Or enter this code manually:{" "}
            <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">
              {state.base32Secret}
            </code>
          </p>
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="code">Enter the 6-digit code your app generates</Label>
        <Input
          id="code"
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          required
          className="max-w-[12ch] font-mono text-lg tracking-widest"
        />
      </div>
      {confirmState?.error ? (
        <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {confirmState.error}
        </p>
      ) : null}
      <div className="flex items-center gap-2">
        <Button type="submit" disabled={confirmPending}>
          {confirmPending ? "Verifying…" : "Confirm enrollment"}
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={() => {
            setState({ kind: "idle" });
            router.refresh();
          }}
        >
          Cancel
        </Button>
      </div>
    </form>
  );
}
