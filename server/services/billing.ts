// Subscription state machine — pure logic.
//
// The schema's SubscriptionStatus tracks our internal view; Stripe's status
// is mirrored to it via webhooks. We additionally compute a derived "access
// state" from the persisted status + dates, used by the gating layout.

import "server-only";

import { SubscriptionStatus } from "@prisma/client";

export type AccessState =
  | { kind: "trial"; daysLeft: number }
  | { kind: "trial_ending_soon"; daysLeft: number } // ≤3 days left, banner shows
  | { kind: "active" }
  | { kind: "trial_expired" } // trial ended, no payment method
  | { kind: "past_due"; daysLeft: number } // Stripe failed payment, in grace
  | { kind: "blocked"; reason: "suspended" | "cancelled" | "expired" };

const TRIAL_BANNER_DAYS = 3;

export function computeAccessState(input: {
  status: SubscriptionStatus | null;
  trialEndsAt: Date | null;
  currentPeriodEnd: Date | null;
  now?: Date;
}): AccessState {
  const now = input.now ?? new Date();

  if (input.status === null) {
    // No subscription record yet — treat as blocked. Signup creates one
    // immediately so this is an unusual state.
    return { kind: "blocked", reason: "suspended" };
  }

  switch (input.status) {
    case SubscriptionStatus.TRIALING: {
      if (!input.trialEndsAt) return { kind: "trial", daysLeft: 14 };
      const msLeft = input.trialEndsAt.getTime() - now.getTime();
      const daysLeft = Math.ceil(msLeft / (1000 * 60 * 60 * 24));
      if (daysLeft <= 0) return { kind: "trial_expired" };
      if (daysLeft <= TRIAL_BANNER_DAYS) return { kind: "trial_ending_soon", daysLeft };
      return { kind: "trial", daysLeft };
    }
    case SubscriptionStatus.ACTIVE:
      return { kind: "active" };
    case SubscriptionStatus.PAST_DUE: {
      const msLeft = input.currentPeriodEnd
        ? input.currentPeriodEnd.getTime() - now.getTime()
        : 0;
      const daysLeft = Math.max(0, Math.ceil(msLeft / (1000 * 60 * 60 * 24)));
      return { kind: "past_due", daysLeft };
    }
    case SubscriptionStatus.CANCELLED:
      return { kind: "blocked", reason: "cancelled" };
    case SubscriptionStatus.EXPIRED:
      return { kind: "blocked", reason: "expired" };
  }
}

export function isAppAccessAllowed(state: AccessState): boolean {
  switch (state.kind) {
    case "trial":
    case "trial_ending_soon":
    case "active":
    case "past_due":
      return true;
    case "trial_expired":
    case "blocked":
      return false;
  }
}

// Stripe → internal status mapping. See webhooks/stripe handler.
export function mapStripeStatusToInternal(stripeStatus: string): SubscriptionStatus {
  switch (stripeStatus) {
    case "trialing":
      return SubscriptionStatus.TRIALING;
    case "active":
      return SubscriptionStatus.ACTIVE;
    case "past_due":
    case "unpaid":
      return SubscriptionStatus.PAST_DUE;
    case "canceled":
      return SubscriptionStatus.CANCELLED;
    case "incomplete_expired":
      return SubscriptionStatus.EXPIRED;
    default:
      // incomplete, paused, etc — treat as past_due for now.
      return SubscriptionStatus.PAST_DUE;
  }
}
