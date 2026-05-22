"use client";

import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { acceptQuoteAction, rejectQuoteAction } from "./actions";

export function AcceptButtons({ token }: { token: string }): React.ReactElement {
  const [error, setError] = useState<string | null>(null);
  const [accepted, setAccepted] = useState(false);
  const [rejected, setRejected] = useState(false);
  const [isPending, startTransition] = useTransition();

  const accept = () => {
    startTransition(async () => {
      setError(null);
      const result = await acceptQuoteAction(token);
      if (result.status === "error") setError(result.message);
      else setAccepted(true);
    });
  };

  const reject = () => {
    if (!confirm("Reject this quote? This cannot be undone.")) return;
    startTransition(async () => {
      setError(null);
      const result = await rejectQuoteAction(token);
      if (result.status === "error") setError(result.message);
      else setRejected(true);
    });
  };

  if (accepted) {
    return (
      <div className="rounded-md border border-emerald-500/30 bg-emerald-500/5 p-4 text-sm">
        Quote accepted. An invoice has been issued and the sender notified.
      </div>
    );
  }
  if (rejected) {
    return (
      <div className="rounded-md border bg-muted p-4 text-sm text-muted-foreground">
        Quote rejected. The sender has been notified.
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <Button onClick={accept} disabled={isPending} size="lg">
          {isPending ? "Working…" : "Accept quote"}
        </Button>
        <Button onClick={reject} disabled={isPending} variant="outline" size="lg">
          Decline
        </Button>
      </div>
      {error ? (
        <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
