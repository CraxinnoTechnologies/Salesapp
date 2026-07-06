"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { toast } from "sonner";

// Server actions that end in redirect() can't reach the client toast API, so
// they append `?toast=<message>` (optionally `&toastType=error`) to the
// redirect target. This listener — mounted once in the root layout — turns
// the param into a toast and immediately strips it from the URL so refreshes
// and copied links don't re-fire it.

export function ToastListener(): null {
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const fired = useRef<string | null>(null);

  useEffect(() => {
    const message = searchParams.get("toast");
    if (!message || fired.current === message) return;
    fired.current = message;

    const type = searchParams.get("toastType");
    if (type === "error") toast.error(message);
    else toast.success(message);

    const rest = new URLSearchParams(searchParams);
    rest.delete("toast");
    rest.delete("toastType");
    const query = rest.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }, [searchParams, pathname, router]);

  return null;
}

// For useActionState forms that stay on the page: fire a toast whenever the
// action returns a fresh success value. Pass something truthy from the action
// result (e.g. `state?.ok ? state : null`) — each successful submit returns a
// new object reference, so repeated submits re-fire while re-renders don't.
export function useSuccessToast(value: unknown, message: string): void {
  const last = useRef<unknown>(null);

  useEffect(() => {
    if (value && value !== last.current) toast.success(message);
    last.current = value;
  }, [value, message]);
}
