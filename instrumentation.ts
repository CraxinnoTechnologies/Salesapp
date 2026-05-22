// Next.js instrumentation hook. Loaded once per runtime (Node + Edge).
// Used to bootstrap Sentry. When SENTRY_DSN isn't set, the imported config
// files are no-ops, so this is safe to ship in every environment.

export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("./sentry.server.config");
  }
  if (process.env.NEXT_RUNTIME === "edge") {
    await import("./sentry.edge.config");
  }
}

export { captureRequestError } from "@sentry/nextjs";
