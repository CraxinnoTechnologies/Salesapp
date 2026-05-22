// Prisma client with the tenant-scoping extension.
//
// Every tenant-scoped model (TENANT_SCOPED_MODELS) is forced to carry
// `companyId` on findMany/findFirst/findUnique/update/updateMany/delete/deleteMany/count/aggregate
// and on the writes (`create`, `createMany`). The extension reads the resolved
// tenant context from `runWithTenantContext`. If no context is set and no
// explicit override is granted, the extension throws.
//
// CLAUDE.md rule: this is the safety net, not the primary defence. Always pass
// companyId explicitly from a resolved server context. The extension catches
// bugs; the explicit param prevents them.

import { AsyncLocalStorage } from "node:async_hooks";

import { Prisma, PrismaClient } from "@prisma/client";

const TENANT_SCOPED_MODELS = new Set<string>([
  "Lead",
  "Contact",
  "Quote",
  "Invoice",
  "Project",
  "Activity",
  // Subscription is 1:1 with Company and uniquely keyed on companyId — treat as scoped.
  "Subscription",
]);

type TenantContext =
  | { kind: "tenant"; companyId: string }
  | { kind: "admin" } // SuperAdmin: bypass scoping. Use sparingly.
  | { kind: "none" }; // No context: tenant-scoped queries will throw.

const tenantStorage = new AsyncLocalStorage<TenantContext>();

export function runWithTenantContext<T>(ctx: TenantContext, fn: () => Promise<T>): Promise<T> {
  return tenantStorage.run(ctx, fn);
}

export function getTenantContext(): TenantContext {
  return tenantStorage.getStore() ?? { kind: "none" };
}

class TenantContextError extends Error {
  constructor(model: string, op: string) {
    super(
      `Tenant-scoped query on ${model}.${op} attempted without a resolved tenant context. ` +
        `Wrap the call in runWithTenantContext(...) or use the admin context for cross-tenant ops.`,
    );
    this.name = "TenantContextError";
  }
}

// --- Prisma client + extension ---

// Keep a singleton across hot-reloads in dev so we don't exhaust connections.
const globalForPrisma = globalThis as unknown as { __prismaRaw?: PrismaClient };

const rawClient = globalForPrisma.__prismaRaw ?? new PrismaClient({ log: ["warn", "error"] });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.__prismaRaw = rawClient;
}

function injectCompanyIdFilter(model: string, args: Record<string, unknown>): void {
  const ctx = getTenantContext();
  if (ctx.kind === "admin") return;
  if (ctx.kind === "none") {
    throw new TenantContextError(model, "where");
  }

  const existingWhere = (args.where ?? {}) as Record<string, unknown>;
  if ("companyId" in existingWhere && existingWhere.companyId !== ctx.companyId) {
    // Block attempts to override the tenant filter from user input.
    throw new TenantContextError(model, "where:companyId-override");
  }
  args.where = { ...existingWhere, companyId: ctx.companyId };
}

function injectCompanyIdData(model: string, data: Record<string, unknown>): void {
  const ctx = getTenantContext();
  if (ctx.kind === "admin") return;
  if (ctx.kind === "none") {
    throw new TenantContextError(model, "data");
  }
  if ("companyId" in data && data.companyId !== ctx.companyId) {
    throw new TenantContextError(model, "data:companyId-override");
  }
  data.companyId = ctx.companyId;
}

const extended = rawClient.$extends({
  name: "tenant-scope",
  query: {
    $allModels: {
      async $allOperations({ model, operation, args, query }) {
        if (!model || !TENANT_SCOPED_MODELS.has(model)) {
          return query(args);
        }

        const argsObj = (args ?? {}) as Record<string, unknown>;

        switch (operation) {
          case "findUnique":
          case "findUniqueOrThrow":
          case "findFirst":
          case "findFirstOrThrow":
          case "findMany":
          case "count":
          case "aggregate":
          case "groupBy":
          case "update":
          case "updateMany":
          case "delete":
          case "deleteMany": {
            injectCompanyIdFilter(model, argsObj);
            break;
          }
          case "create": {
            const data = (argsObj.data ?? {}) as Record<string, unknown>;
            injectCompanyIdData(model, data);
            argsObj.data = data;
            break;
          }
          case "createMany": {
            const data = argsObj.data;
            if (Array.isArray(data)) {
              for (const row of data as Record<string, unknown>[]) {
                injectCompanyIdData(model, row);
              }
            } else if (data && typeof data === "object") {
              injectCompanyIdData(model, data as Record<string, unknown>);
            }
            break;
          }
          case "upsert": {
            injectCompanyIdFilter(model, argsObj);
            const create = (argsObj.create ?? {}) as Record<string, unknown>;
            injectCompanyIdData(model, create);
            argsObj.create = create;
            break;
          }
          default:
            // Unknown ops fall through unmodified.
            break;
        }

        return query(argsObj as Prisma.Args<typeof query, typeof operation>);
      },
    },
  },
});

// `db` is the extended client — use this everywhere in tenant code.
// `db.$raw` exposes the un-extended client for cases that genuinely cross
// tenants (subdomain lookup, auth, SuperAdmin ops). Keep $raw use rare and
// reviewed.
type DbClient = typeof extended & { $raw: PrismaClient };

const dbWithRaw = Object.assign(extended, { $raw: rawClient }) as DbClient;

export const db = dbWithRaw;
export { Prisma };

/**
 * Tenant-scoped create-data helper. The tenant extension injects `companyId`
 * at query time, but Prisma's generated types still require it statically.
 * Wrap your data with `tenantData<Prisma.XxxUncheckedCreateInput>({...})` to
 * tell the typechecker that companyId is handled.
 *
 * Only use inside services that already verified they're running with a
 * resolved tenant context.
 */
export function tenantData<T>(data: Omit<T, "companyId" | "company">): T {
  return data as T;
}
