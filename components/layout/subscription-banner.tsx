import Link from "next/link";

import type { AccessState } from "@/server/services/billing";

export function SubscriptionBanner({
  state,
  isCompanyAdmin,
}: {
  state: AccessState;
  isCompanyAdmin: boolean;
}): React.ReactElement | null {
  let body: string | null = null;
  let tone: "info" | "warn" | "block" = "info";

  switch (state.kind) {
    case "trial_ending_soon":
      tone = "warn";
      body = `Your trial ends in ${state.daysLeft} day${state.daysLeft === 1 ? "" : "s"}.`;
      break;
    case "past_due":
      tone = "warn";
      body = "Your last payment failed — please update your card to keep your workspace active.";
      break;
    case "trial_expired":
      tone = "block";
      body = "Your free trial has ended. Add a payment method to keep using your workspace.";
      break;
    case "blocked":
      tone = "block";
      body =
        state.reason === "suspended"
          ? "Your workspace has been suspended. Contact support to restore access."
          : state.reason === "cancelled"
            ? "Your subscription was cancelled."
            : "Your subscription has expired.";
      break;
    default:
      return null;
  }

  const toneClass =
    tone === "block"
      ? "border-destructive/40 bg-destructive/10 text-destructive"
      : tone === "warn"
        ? "border-amber-500/30 bg-amber-500/10"
        : "border-border bg-muted";

  return (
    <div className={`flex items-center justify-between border-b px-6 py-3 text-sm ${toneClass}`}>
      <span>{body}</span>
      {isCompanyAdmin ? (
        <Link
          href="/settings/billing"
          className="font-medium underline-offset-4 hover:underline"
        >
          Manage billing →
        </Link>
      ) : null}
    </div>
  );
}
