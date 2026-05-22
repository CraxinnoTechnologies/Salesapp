import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { publicProcedure, router } from "@/server/trpc";
import { CompanyServiceError, provisionCompany } from "@/server/services/companies";

const signupInputSchema = z.object({
  companyName: z.string().min(1).max(120),
  subdomain: z
    .string()
    .min(1)
    .max(63)
    .regex(/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/, {
      message: "Lowercase letters, numbers, and hyphens only — no leading/trailing hyphen",
    }),
  adminName: z.string().min(1).max(120),
  adminEmail: z.string().email(),
  adminPassword: z.string().min(10).max(200),
  country: z.string().length(2).optional(),
});

export const signupRouter = router({
  createCompany: publicProcedure
    .input(signupInputSchema)
    .mutation(async ({ input }) => {
      try {
        return await provisionCompany(input);
      } catch (err) {
        if (err instanceof CompanyServiceError) {
          const codeMap = {
            SUBDOMAIN_TAKEN: "CONFLICT",
            SUBDOMAIN_INVALID: "BAD_REQUEST",
            EMAIL_TAKEN: "CONFLICT",
            NO_LAUNCH_PLAN: "INTERNAL_SERVER_ERROR",
            INTERNAL: "INTERNAL_SERVER_ERROR",
          } as const;
          throw new TRPCError({ code: codeMap[err.code], message: err.message });
        }
        throw err;
      }
    }),
});
