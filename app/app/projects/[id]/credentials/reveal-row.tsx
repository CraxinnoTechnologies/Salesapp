"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  grantTwoFactorAction,
  revealCredentialAction,
} from "./actions";

type Mode =
  | { kind: "masked" }
  | { kind: "needs_enroll" }
  | { kind: "prompt"; error?: string }
  | { kind: "revealed"; value: string; secondsLeft: number }
  | { kind: "error"; message: string };

const AUTO_MASK_SECONDS = 30;

export function RevealRow({ credentialId }: { credentialId: string }): React.ReactElement {
  const [mode, setMode] = useState<Mode>({ kind: "masked" });
  const [code, setCode] = useState("");
  const [isPending, startTransition] = useTransition();

  // Auto-mask the value after AUTO_MASK_SECONDS.
  useEffect(() => {
    if (mode.kind !== "revealed") return;
    const t = setInterval(() => {
      setMode((m) => {
        if (m.kind !== "revealed") return m;
        if (m.secondsLeft <= 1) return { kind: "masked" };
        return { ...m, secondsLeft: m.secondsLeft - 1 };
      });
    }, 1000);
    return () => clearInterval(t);
  }, [mode.kind]);

  const onReveal = () => {
    startTransition(async () => {
      const result = await revealCredentialAction(credentialId);
      switch (result.kind) {
        case "ok":
          setMode({ kind: "revealed", value: result.value, secondsLeft: AUTO_MASK_SECONDS });
          break;
        case "needs_2fa":
          setMode({ kind: "prompt" });
          break;
        case "needs_enroll":
          setMode({ kind: "needs_enroll" });
          break;
        case "error":
          setMode({ kind: "error", message: result.message });
          break;
      }
    });
  };

  const onSubmitCode = () => {
    startTransition(async () => {
      const grant = await grantTwoFactorAction(code);
      if (!grant.ok) {
        setMode({ kind: "prompt", error: grant.error ?? "Invalid code" });
        return;
      }
      const reveal = await revealCredentialAction(credentialId);
      if (reveal.kind === "ok") {
        setMode({ kind: "revealed", value: reveal.value, secondsLeft: AUTO_MASK_SECONDS });
        setCode("");
      } else if (reveal.kind === "error") {
        setMode({ kind: "error", message: reveal.message });
      } else {
        setMode({ kind: "prompt", error: "Still couldn't verify — try again" });
      }
    });
  };

  if (mode.kind === "revealed") {
    return (
      <div className="flex items-center gap-2">
        <code className="rounded bg-muted px-2 py-1 font-mono text-xs">{mode.value}</code>
        <span className="text-xs text-muted-foreground">auto-masks in {mode.secondsLeft}s</span>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => setMode({ kind: "masked" })}
          type="button"
        >
          Hide
        </Button>
      </div>
    );
  }

  if (mode.kind === "needs_enroll") {
    return (
      <p className="text-xs text-muted-foreground">
        Enroll in 2FA first —{" "}
        <Link href="/settings/security" className="underline">
          Settings → Security
        </Link>
      </p>
    );
  }

  if (mode.kind === "prompt") {
    return (
      <div className="flex items-center gap-2">
        <Input
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
          placeholder="6-digit code"
          inputMode="numeric"
          autoFocus
          className="w-32 font-mono tracking-widest"
        />
        <Button size="sm" onClick={onSubmitCode} disabled={isPending || code.length !== 6}>
          {isPending ? "Verifying…" : "Reveal"}
        </Button>
        {mode.error ? <span className="text-xs text-destructive">{mode.error}</span> : null}
      </div>
    );
  }

  if (mode.kind === "error") {
    return <span className="text-xs text-destructive">{mode.message}</span>;
  }

  return (
    <div className="flex items-center gap-2">
      <code className="rounded bg-muted px-2 py-1 font-mono text-xs">••••••••</code>
      <Button size="sm" variant="outline" onClick={onReveal} disabled={isPending} type="button">
        {isPending ? "…" : "Reveal"}
      </Button>
    </div>
  );
}
