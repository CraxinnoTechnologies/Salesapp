// Replacement for next/server-only in test environments. The real module
// throws if imported on the client; under vitest there is no client, so a
// no-op export is the right behaviour.
export {};
