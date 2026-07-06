import "server-only";

import { cache } from "react";

import { getServerCaller } from "@/lib/trpc-caller";

// React's `cache()` memoizes the result for the duration of a single request
// render pass. The project detail layout AND its child page both need the full
// project payload (Hero/Metrics/Tabs in the layout, Form/Milestones/Team in the
// page). Without this dedupe, each navigation fired two identical Postgres
// queries — measured ~700ms extra per nav. With it, layout and page share one
// fetch.

export const loadProject = cache(async (id: string) => {
  const trpc = await getServerCaller();
  return trpc.projects.get({ id });
});
