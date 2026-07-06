// tRPC init, context, and procedure types.
//
// The procedure types ARE the auth boundary — every domain procedure must use
// one of these so role/tenant checks show up in code review. Never check roles
// inside a handler body alone.

import "server-only";

import { initTRPC, TRPCError } from "@trpc/server";
import superjson from "superjson";
import { ZodError } from "zod";

import type { Session } from "next-auth";

import { auth } from "@/lib/auth";
import { runWithTenantContext } from "@/lib/db";
import { Role } from "@prisma/client";

// --- Context ---
//
// Built per request. The HTTP handler in app/api/trpc/[trpc]/route.ts and the
// server-side caller (lib/trpc-caller.ts) both build this. The tenant
// AsyncLocalStorage is set up by the procedure middleware, not in createContext
// itself — different procedures need different contexts (SuperAdmin bypasses,
// tenant-scoped resolves from subdomain header).

export type RequestHeaders = {
  get(name: string): string | null;
};

export type TrpcContext = {
  session: Session | null;
  headers: RequestHeaders;
};

export async function createTRPCContext(opts: { headers: RequestHeaders }): Promise<TrpcContext> {
  // Auth.js v5 `auth()` is overloaded; cast to the no-arg server-component shape.
  const session = (await (auth as unknown as () => Promise<Session | null>)()) ?? null;
  return { session, headers: opts.headers };
}

// --- Initialise tRPC ---

const t = initTRPC.context<TrpcContext>().create({
  transformer: superjson,
  errorFormatter: ({ shape, error }) => ({
    ...shape,
    data: {
      ...shape.data,
      zodError: error.cause instanceof ZodError ? error.cause.flatten() : null,
    },
  }),
});

export const router = t.router;
export const createCallerFactory = t.createCallerFactory;

// --- Procedures ---

/** Public: no auth required. Marketing routes, public share-token reads. */
export const publicProcedure = t.procedure;

/** Authenticated user — any role. */
export const protectedProcedure = t.procedure.use(async ({ ctx, next }) => {
  if (!ctx.session?.user) {
    throw new TRPCError({ code: "UNAUTHORIZED", message: "Sign in required" });
  }
  return next({
    ctx: { ...ctx, session: ctx.session, user: ctx.session.user },
  });
});

/**
 * SuperAdmin only. Crosses tenants — sets the admin context on
 * AsyncLocalStorage so the tenant extension allows cross-tenant queries.
 */
export const adminProcedure = protectedProcedure.use(async ({ ctx, next }) => {
  if (!ctx.session?.user?.roles.includes(Role.SUPER_ADMIN)) {
    throw new TRPCError({ code: "FORBIDDEN", message: "SuperAdmin only" });
  }
  return runWithTenantContext({ kind: "admin" }, () => next({ ctx }));
});

/**
 * Tenant-scoped procedure: authed user + resolved tenant context. Reads the
 * tenant subdomain from the request header (set by middleware) and confirms
 * the caller belongs to that tenant. SuperAdmin can call into a tenant via
 * the x-tenant-subdomain header (e.g. impersonation flows).
 */
export const companyProcedure = protectedProcedure.use(async ({ ctx, next }) => {
  const subdomain = ctx.headers.get("x-tenant-subdomain");
  if (!subdomain) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "No tenant subdomain on this request",
    });
  }

  // Share the same cached subdomain → company lookup the (app) layout uses.
  // Without this, every tRPC call (form submit, list refresh, mutation) ate a
  // fresh Postgres round-trip for tenant scoping.
  const { getCachedCompanyBySubdomain } = await import("@/lib/tenant-resolve");
  const company = await getCachedCompanyBySubdomain(subdomain);
  if (!company) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Workspace not found" });
  }

  const isSuper = ctx.session!.user.roles.includes(Role.SUPER_ADMIN);
  if (!isSuper && ctx.session!.user.companyId !== company.companyId) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Not your workspace" });
  }

  return runWithTenantContext(
    { kind: "tenant", companyId: company.companyId },
    () =>
      next({
        ctx: {
          ...ctx,
          tenant: {
            companyId: company.companyId,
            subdomain: company.subdomain,
            status: company.status,
          },
        },
      }),
  );
});

/** Tenant-scoped + role-gated. Build with `roleProcedure([Role.COMPANY_ADMIN])` etc. */
export function roleProcedure(allowed: Role[]) {
  return companyProcedure.use(async ({ ctx, next }) => {
    const userRoles: Role[] = ctx.session!.user.roles;
    const allowedSet = new Set(allowed);
    const hit = userRoles.some((r: Role) => allowedSet.has(r));
    if (!hit && !userRoles.includes(Role.SUPER_ADMIN)) {
      throw new TRPCError({ code: "FORBIDDEN", message: "Role not permitted" });
    }
    return next({ ctx });
  });
}

/**
 * Any internal staff role — everyone in a tenant EXCEPT CLIENT (SUPER_ADMIN
 * implicitly allowed for impersonation). Use for reads of internal sales data
 * (leads, contacts, quotes, invoices, analytics, team roster). CLIENT users
 * reach their own data through the dedicated `*Mine` / scoped procedures and
 * the public share-token pages — never through these list/get endpoints.
 */
export const staffProcedure = roleProcedure([
  Role.COMPANY_ADMIN,
  Role.MANAGER,
  Role.SALES_REP,
  Role.TEAM_MEMBER,
]);
