"use client";

import { useActionState } from "react";
import { Sparkles } from "lucide-react";

import { Button } from "@/components/ui/button";

import { askClaudeAction, type AskClaudeState } from "./actions";

export function AskClaude({
  projectId,
  configured,
}: {
  projectId: string;
  configured: boolean;
}): React.ReactElement {
  const action = askClaudeAction.bind(null, projectId);
  const [state, formAction, pending] = useActionState<AskClaudeState, FormData>(action, null);

  return (
    <div className="flex flex-col gap-3">
      {!configured ? (
        <p className="rounded-md border bg-muted/40 p-3 text-sm text-muted-foreground">
          Set <code className="font-mono text-xs">ANTHROPIC_API_KEY</code> in{" "}
          <code className="font-mono text-xs">.env.local</code> to enable in-app answers. The
          knowledge pack download works without it.
        </p>
      ) : null}

      <form action={formAction} className="flex flex-col gap-2">
        <textarea
          name="question"
          rows={2}
          required
          disabled={!configured}
          placeholder="e.g. What did the client decide about push notifications, and is it billed yet?"
          className="rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm disabled:opacity-50"
        />
        <div>
          <Button type="submit" disabled={pending || !configured}>
            <Sparkles className="size-3.5" aria-hidden />
            {pending ? "Thinking…" : "Ask Claude"}
          </Button>
        </div>
      </form>

      {state && "error" in state ? (
        <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {state.error}
        </p>
      ) : null}
      {state && "answer" in state ? (
        <div className="rounded-lg border bg-muted/30 p-4">
          <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {state.question}
          </p>
          <p className="whitespace-pre-wrap text-sm">{state.answer}</p>
          <p className="mt-3 text-xs text-muted-foreground">
            Grounded in this project&rsquo;s knowledge pack — details, milestones, financials,
            intake submissions, and the discussion log.
          </p>
        </div>
      ) : null}
    </div>
  );
}
