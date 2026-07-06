"use client";

// PostHog client provider. Initialises once when NEXT_PUBLIC_POSTHOG_KEY is
// set. With the key absent the provider is a passthrough — the call to
// `posthog.capture` from anywhere in the app is a safe no-op because we
// guard the init.

import { useEffect } from "react";

export function PostHogProvider({
  children,
}: {
  children: React.ReactNode;
}): React.ReactElement {
  useEffect(() => {
    const key = process.env.NEXT_PUBLIC_POSTHOG_KEY;
    if (!key) return;
    if (typeof window === "undefined") return;

    // Dynamic import keeps posthog-js out of the initial bundle entirely —
    // it only downloads when a key is configured, after hydration.
    void import("posthog-js").then(({ default: posthog }) => {
      if ((posthog as unknown as { __loaded?: boolean }).__loaded) return;
      posthog.init(key, {
        api_host: process.env.NEXT_PUBLIC_POSTHOG_HOST ?? "https://us.i.posthog.com",
        person_profiles: "identified_only",
        capture_pageview: true,
        capture_pageleave: true,
        autocapture: false, // explicit tracking — avoid surprises
      });
    });
  }, []);

  return <>{children}</>;
}
