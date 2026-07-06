import { router } from "@/server/trpc";
import { activityRouter } from "@/server/routers/activity";
import { adminRouter } from "@/server/routers/admin";
import { analyticsRouter } from "@/server/routers/analytics";
import { attachmentsRouter } from "@/server/routers/attachments";
import { billingRouter } from "@/server/routers/billing";
import { contactsRouter } from "@/server/routers/contacts";
import { credentialsRouter } from "@/server/routers/credentials";
import { discussionsRouter } from "@/server/routers/discussions";
import { invitationsRouter } from "@/server/routers/invitations";
import { invoicesRouter } from "@/server/routers/invoices";
import { leadsRouter } from "@/server/routers/leads";
import { milestonesRouter } from "@/server/routers/milestones";
import { projectAppsRouter } from "@/server/routers/projectApps";
import { projectFilesRouter } from "@/server/routers/projectFiles";
import { profileRouter } from "@/server/routers/profile";
import { projectUpdatesRouter } from "@/server/routers/projectUpdates";
import { projectsRouter } from "@/server/routers/projects";
import { quotesRouter } from "@/server/routers/quotes";
import { signupRouter } from "@/server/routers/signup";
import { tasksRouter } from "@/server/routers/tasks";
import { teamRouter } from "@/server/routers/team";
import { twoFactorRouter } from "@/server/routers/twoFactor";

export const appRouter = router({
  admin: adminRouter,
  profile: profileRouter,
  billing: billingRouter,
  signup: signupRouter,
  invitations: invitationsRouter,
  team: teamRouter,
  contacts: contactsRouter,
  leads: leadsRouter,
  quotes: quotesRouter,
  invoices: invoicesRouter,
  projects: projectsRouter,
  milestones: milestonesRouter,
  tasks: tasksRouter,
  projectUpdates: projectUpdatesRouter,
  projectFiles: projectFilesRouter,
  projectApps: projectAppsRouter,
  attachments: attachmentsRouter,
  discussions: discussionsRouter,
  credentials: credentialsRouter,
  twoFactor: twoFactorRouter,
  analytics: analyticsRouter,
  activity: activityRouter,
});

export type AppRouter = typeof appRouter;
