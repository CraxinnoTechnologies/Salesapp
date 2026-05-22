"use client";

// Last-resort error boundary for runtime errors that escape route handlers.
// Reports to Sentry if configured; renders a minimal friendly page either way.

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";

export default function GlobalError({
  error,
}: {
  error: Error & { digest?: string };
}): React.ReactElement {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif", padding: 24 }}>
        <h1 style={{ fontSize: 24, marginBottom: 8 }}>Something went wrong</h1>
        <p style={{ color: "#666" }}>
          The error has been reported. Try refreshing — if it persists, contact{" "}
          <a href="mailto:sales@craxinno.com">sales@craxinno.com</a>.
        </p>
        {error.digest ? (
          <p style={{ color: "#888", fontSize: 12, marginTop: 16 }}>
            Error ref: <code>{error.digest}</code>
          </p>
        ) : null}
      </body>
    </html>
  );
}
