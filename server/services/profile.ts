// Self-service profile reads/writes. Always scoped to the session user's own
// row — callers pass the authenticated user id from context, never input.

import "server-only";

import { db } from "@/lib/db";

export async function getOwnProfile(userId: string) {
  return db.$raw.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      roles: true,
      twoFactorEnabled: true,
      createdAt: true,
      company: { select: { name: true, subdomain: true } },
    },
  });
}

export async function updateOwnName(userId: string, name: string) {
  return db.$raw.user.update({
    where: { id: userId },
    data: { name: name.trim() },
    select: { id: true, name: true },
  });
}
