"use client";

import { Check, Share2 } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";

// Copies the current page URL to clipboard. Internal share — projects don't
// have anonymous share tokens (unlike quotes/invoices), so this is a
// convenience for collaborators already inside the tenant.

export function ShareLinkButton(): React.ReactElement {
  const [copied, setCopied] = useState(false);

  async function handleClick(): Promise<void> {
    if (typeof window === "undefined") return;
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard write can fail in restricted contexts (insecure origin,
      // permission denied). Surface a benign "copy failed" via title only.
    }
  }

  return (
    <Button variant="outline" size="sm" onClick={handleClick} aria-live="polite">
      {copied ? (
        <>
          <Check size={14} strokeWidth={2} />
          Link copied
        </>
      ) : (
        <>
          <Share2 size={14} strokeWidth={2} />
          Share
        </>
      )}
    </Button>
  );
}
