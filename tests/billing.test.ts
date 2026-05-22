import { describe, expect, it } from "vitest";

import {
  computeAccessState,
  isAppAccessAllowed,
  mapStripeStatusToInternal,
} from "@/server/services/billing";
import { SubscriptionStatus } from "@prisma/client";

const NOW = new Date("2026-06-01T00:00:00Z");
const inDays = (n: number) => new Date(NOW.getTime() + n * 24 * 60 * 60 * 1000);

describe("computeAccessState", () => {
  it("returns 'trial' when trial has many days left", () => {
    const s = computeAccessState({
      status: SubscriptionStatus.TRIALING,
      trialEndsAt: inDays(10),
      currentPeriodEnd: inDays(10),
      now: NOW,
    });
    expect(s.kind).toBe("trial");
    expect(s.kind === "trial" && s.daysLeft).toBe(10);
  });

  it("flips to 'trial_ending_soon' inside the 3-day window", () => {
    const s = computeAccessState({
      status: SubscriptionStatus.TRIALING,
      trialEndsAt: inDays(2),
      currentPeriodEnd: inDays(2),
      now: NOW,
    });
    expect(s.kind).toBe("trial_ending_soon");
  });

  it("returns 'trial_expired' once the trial date has passed", () => {
    const s = computeAccessState({
      status: SubscriptionStatus.TRIALING,
      trialEndsAt: inDays(-1),
      currentPeriodEnd: inDays(-1),
      now: NOW,
    });
    expect(s.kind).toBe("trial_expired");
    expect(isAppAccessAllowed(s)).toBe(false);
  });

  it("returns 'active' for ACTIVE subscriptions", () => {
    expect(
      computeAccessState({
        status: SubscriptionStatus.ACTIVE,
        trialEndsAt: null,
        currentPeriodEnd: inDays(20),
        now: NOW,
      }).kind,
    ).toBe("active");
  });

  it("returns 'past_due' for PAST_DUE — still allowed during grace", () => {
    const s = computeAccessState({
      status: SubscriptionStatus.PAST_DUE,
      trialEndsAt: null,
      currentPeriodEnd: inDays(5),
      now: NOW,
    });
    expect(s.kind).toBe("past_due");
    expect(isAppAccessAllowed(s)).toBe(true);
  });

  it("blocks SUSPENDED and CANCELLED and EXPIRED", () => {
    for (const status of [
      SubscriptionStatus.CANCELLED,
      SubscriptionStatus.EXPIRED,
    ]) {
      const s = computeAccessState({
        status,
        trialEndsAt: null,
        currentPeriodEnd: inDays(0),
        now: NOW,
      });
      expect(s.kind).toBe("blocked");
      expect(isAppAccessAllowed(s)).toBe(false);
    }
  });

  it("blocks a missing subscription", () => {
    const s = computeAccessState({
      status: null,
      trialEndsAt: null,
      currentPeriodEnd: null,
      now: NOW,
    });
    expect(s.kind).toBe("blocked");
  });
});

describe("mapStripeStatusToInternal", () => {
  it("maps known Stripe statuses", () => {
    expect(mapStripeStatusToInternal("trialing")).toBe(SubscriptionStatus.TRIALING);
    expect(mapStripeStatusToInternal("active")).toBe(SubscriptionStatus.ACTIVE);
    expect(mapStripeStatusToInternal("past_due")).toBe(SubscriptionStatus.PAST_DUE);
    expect(mapStripeStatusToInternal("unpaid")).toBe(SubscriptionStatus.PAST_DUE);
    expect(mapStripeStatusToInternal("canceled")).toBe(SubscriptionStatus.CANCELLED);
    expect(mapStripeStatusToInternal("incomplete_expired")).toBe(SubscriptionStatus.EXPIRED);
  });

  it("falls back to PAST_DUE for unknown statuses (incomplete, paused)", () => {
    expect(mapStripeStatusToInternal("incomplete")).toBe(SubscriptionStatus.PAST_DUE);
    expect(mapStripeStatusToInternal("paused")).toBe(SubscriptionStatus.PAST_DUE);
  });
});
