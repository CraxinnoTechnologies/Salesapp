// Liveness + readiness check. Returns 200 with build info when the app is
// up; pings the DB to confirm readiness. Used by uptime monitors and load
// balancers.

import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  const started = Date.now();
  let dbOk = false;
  try {
    await db.$raw.$queryRaw`SELECT 1`;
    dbOk = true;
  } catch {
    dbOk = false;
  }
  const body = {
    status: dbOk ? "ok" : "degraded",
    db: dbOk,
    uptimeMs: Math.round(process.uptime() * 1000),
    rttMs: Date.now() - started,
    env: process.env.NODE_ENV ?? "unknown",
    time: new Date().toISOString(),
  };
  return new Response(JSON.stringify(body), {
    status: dbOk ? 200 : 503,
    headers: {
      "content-type": "application/json",
      "cache-control": "no-store",
    },
  });
}
