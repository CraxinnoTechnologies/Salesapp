// Server-side tRPC caller for use in Server Components and Server Actions.
// Builds context from the current request headers so the auth and tenant
// middleware see the same view as the HTTP handler.

import "server-only";

import { headers as nextHeaders } from "next/headers";

import { createCallerFactory, createTRPCContext } from "@/server/trpc";
import { appRouter } from "@/server/routers/_app";

const createCaller = createCallerFactory(appRouter);

export async function getServerCaller() {
  const h = await nextHeaders();
  const ctx = await createTRPCContext({ headers: h });
  return createCaller(ctx);
}
