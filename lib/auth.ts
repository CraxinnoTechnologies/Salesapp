// Auth.js v5 (NextAuth) configuration. DB sessions via Prisma adapter so we can
// revoke from the admin UI. Cookie scoped to the parent domain so a user moves
// seamlessly between admin and tenant subdomains within a single login. See
// sales-saas-spec.md §3.3.

import { PrismaAdapter } from "@auth/prisma-adapter";
import bcrypt from "bcryptjs";
import NextAuth, { type NextAuthConfig } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import { z } from "zod";

import { db } from "@/lib/db";
import { Role } from "@prisma/client";

const credentialsSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

function cookieDomain(): string | undefined {
  const root = process.env.NEXT_PUBLIC_ROOT_DOMAIN;
  if (!root) return undefined;
  // `.localhost` works in modern Chromium/Firefox; older Safari may reject.
  // The leading dot is what scopes the cookie across subdomains.
  return `.${root}`;
}

const isProd = process.env.NODE_ENV === "production";

const providers: NextAuthConfig["providers"] = [
  Credentials({
    name: "Email and password",
    credentials: {
      email: { label: "Email", type: "email" },
      password: { label: "Password", type: "password" },
    },
    authorize: async (raw) => {
      const parsed = credentialsSchema.safeParse(raw);
      if (!parsed.success) return null;

      const user = await db.$raw.user.findUnique({
        where: { email: parsed.data.email.toLowerCase() },
      });
      if (!user?.passwordHash) return null;

      const ok = await bcrypt.compare(parsed.data.password, user.passwordHash);
      if (!ok) return null;

      return {
        id: user.id,
        email: user.email,
        name: user.name,
        image: user.image,
      };
    },
  }),
];

if (process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET) {
  providers.push(
    Google({
      clientId: process.env.AUTH_GOOGLE_ID,
      clientSecret: process.env.AUTH_GOOGLE_SECRET,
    }),
  );
}

export const authConfig: NextAuthConfig = {
  // PrismaAdapter still used for Google OAuth account linking (Account table).
  // Session strategy is JWT because Auth.js v5 does not support credentials +
  // database sessions together. The trade-off vs. spec: we lose one-click
  // session revocation from the admin UI. Easy to add later via a per-user
  // `tokenVersion` field + jwt callback check if we need it.
  adapter: PrismaAdapter(db.$raw),
  session: { strategy: "jwt" },
  // Multi-tenant subdomain hosts (`acme.yoursite.com`, `admin.yoursite.com`)
  // don't match a single NEXTAUTH_URL. trustHost lets Auth.js honour any
  // request host. Safe here because cookies are scoped to the parent domain
  // and we still verify the JWT signature using NEXTAUTH_SECRET.
  trustHost: true,
  pages: {
    signIn: "/login",
  },
  cookies: {
    sessionToken: {
      name: isProd ? "__Secure-authjs.session-token" : "authjs.session-token",
      options: {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: isProd,
        domain: cookieDomain(),
      },
    },
  },
  callbacks: {
    // Auth.js v5's default `redirect` callback rejects anything that isn't
    // same-origin and falls back to baseUrl. That breaks our multi-tenant
    // flow — login on apex needs to land the user on their tenant subdomain.
    // Allow any URL whose host is the configured root domain or a subdomain
    // of it. Everything else still falls back to baseUrl.
    redirect: async ({ url, baseUrl }) => {
      try {
        const target = new URL(url, baseUrl);
        const root = (process.env.NEXT_PUBLIC_ROOT_DOMAIN ?? "localhost").toLowerCase();
        const host = target.hostname.toLowerCase();
        if (host === root || host.endsWith(`.${root}`)) {
          return target.toString();
        }
      } catch {
        // fall through
      }
      // Same-origin paths are always safe.
      if (url.startsWith("/")) return new URL(url, baseUrl).toString();
      return baseUrl;
    },
    jwt: async ({ token, user }) => {
      // First sign-in: hydrate the token with companyId + roles from DB.
      if (user?.id) {
        const dbUser = await db.$raw.user.findUnique({
          where: { id: user.id },
          select: { id: true, companyId: true, roles: true },
        });
        if (dbUser) {
          token.id = dbUser.id;
          token.companyId = dbUser.companyId;
          token.roles = dbUser.roles;
        }
      }
      return token;
    },
    session: async ({ session, token }) => {
      // Token always present in JWT strategy. Pull our cached fields back out.
      session.user.id = (token.id as string | undefined) ?? "";
      session.user.companyId = (token.companyId as string | null | undefined) ?? null;
      session.user.roles = (token.roles as Role[] | undefined) ?? [];
      return session;
    },
  },
  providers,
};

export const { handlers, auth, signIn, signOut } = NextAuth(authConfig);

// Module augmentation for the session payload.
declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      email?: string | null;
      name?: string | null;
      image?: string | null;
      companyId: string | null;
      roles: Role[];
    };
  }
}
