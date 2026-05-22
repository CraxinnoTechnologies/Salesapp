"use client";

import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { payWithStripeAction, payWithRazorpayAction } from "./actions";

export function PayButtons({
  token,
  currency,
  stripeEnabled,
  razorpayEnabled,
}: {
  token: string;
  currency: string;
  stripeEnabled: boolean;
  razorpayEnabled: boolean;
}): React.ReactElement {
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const isInr = currency.toUpperCase() === "INR";

  if (!stripeEnabled && !razorpayEnabled) {
    return (
      <div className="rounded-md border bg-muted p-4 text-sm text-muted-foreground">
        Online payment isn&rsquo;t configured for this workspace yet. Contact the sender to pay
        directly.
      </div>
    );
  }

  const start = (handler: (t: string) => Promise<{ error?: string } | null>) => () => {
    startTransition(async () => {
      setError(null);
      const res = await handler(token);
      if (res?.error) setError(res.error);
    });
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        {stripeEnabled && !isInr ? (
          <Button onClick={start(payWithStripeAction)} disabled={isPending} size="lg">
            {isPending ? "Redirecting…" : "Pay with card"}
          </Button>
        ) : null}
        {razorpayEnabled && isInr ? (
          <Button onClick={start(payWithRazorpayAction)} disabled={isPending} size="lg">
            {isPending ? "Redirecting…" : "Pay via Razorpay"}
          </Button>
        ) : null}
      </div>
      {error ? (
        <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
