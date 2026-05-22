// Team management — invitations + member listing.
//
// CompanyAdmin issues invitations; the invitee accepts via /accept-invite/[token]
// which creates the User row. Email delivery is Phase 3 — until then the UI
// surfaces the accept URL via "Copy invite link".

import "server-only";

import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";

import { db, getTenantContext, runWithTenantContext } from "@/lib/db";
import { logActivity } from "@/server/services/activity";
import { Role } from "@prisma/client";

const INVITATION_TTL_DAYS = 7;

export class TeamServiceError extends Error {
  constructor(
    public code:
      | "EMAIL_TAKEN"
      | "ALREADY_INVITED"
      | "INVITATION_INVALID"
      | "INVITATION_EXPIRED"
      | "INVITATION_USED"
      | "PASSWORD_TOO_SHORT",
    message: string,
  ) {
    super(message);
    this.name = "TeamServiceError";
  }
}

function generateToken(): string {
  return randomBytes(32).toString("base64url");
}

function tenantCompanyId(): string {
  const ctx = getTenantContext();
  if (ctx.kind !== "tenant") {
    throw new Error("team service called without tenant context");
  }
  return ctx.companyId;
}

// --- Listing ---

/** Lightweight member list — usable by anyone in the tenant for pickers etc. */
export async function listMembers() {
  const companyId = tenantCompanyId();
  return db.$raw.user.findMany({
    where: { companyId },
    orderBy: { name: "asc" },
    select: { id: true, name: true, email: true, roles: true },
  });
}

export async function listTeam() {
  const companyId = tenantCompanyId();
  const [users, invitations] = await Promise.all([
    db.$raw.user.findMany({
      where: { companyId },
      orderBy: { createdAt: "asc" },
      select: { id: true, name: true, email: true, roles: true, createdAt: true },
    }),
    db.$raw.invitation.findMany({
      where: { companyId, acceptedAt: null },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        email: true,
        name: true,
        roles: true,
        token: true,
        expiresAt: true,
        createdAt: true,
        invitedBy: { select: { id: true, name: true } },
      },
    }),
  ]);

  return { users, invitations };
}

// --- Invitations ---

export type CreateInvitationInput = {
  email: string;
  name?: string;
  roles: Role[];
  invitedById: string;
};

export async function createInvitation(input: CreateInvitationInput) {
  const companyId = tenantCompanyId();
  const email = input.email.trim().toLowerCase();

  if (input.roles.length === 0) {
    throw new TeamServiceError("INVITATION_INVALID", "Pick at least one role");
  }
  if (input.roles.includes(Role.SUPER_ADMIN)) {
    throw new TeamServiceError("INVITATION_INVALID", "Cannot invite a SuperAdmin");
  }

  // Existing User on the platform → block. We could allow inviting a user
  // from another tenant later, but for v1 keep it simple.
  const existingUser = await db.$raw.user.findUnique({
    where: { email },
    select: { id: true, companyId: true },
  });
  if (existingUser) {
    throw new TeamServiceError("EMAIL_TAKEN", "Someone with that email already has an account");
  }

  // Existing open invitation for this email in this company → block.
  const existingInvite = await db.$raw.invitation.findFirst({
    where: { companyId, email, acceptedAt: null },
    select: { id: true },
  });
  if (existingInvite) {
    throw new TeamServiceError("ALREADY_INVITED", "There's already an open invite for that email");
  }

  const token = generateToken();
  const expiresAt = new Date(Date.now() + INVITATION_TTL_DAYS * 24 * 60 * 60 * 1000);

  const invite = await db.$raw.invitation.create({
    data: {
      companyId,
      email,
      name: input.name?.trim() || null,
      roles: input.roles,
      invitedById: input.invitedById,
      token,
      expiresAt,
    },
  });

  await logActivity({
    userId: input.invitedById,
    entityType: "Invitation",
    entityId: invite.id,
    action: "invited",
    metadata: { email, roles: input.roles },
  });

  return invite;
}

export async function revokeInvitation(invitationId: string, byUserId: string) {
  const companyId = tenantCompanyId();
  const invite = await db.$raw.invitation.findFirst({
    where: { id: invitationId, companyId, acceptedAt: null },
    select: { id: true, email: true },
  });
  if (!invite) {
    throw new TeamServiceError("INVITATION_INVALID", "Invitation not found");
  }
  await db.$raw.invitation.delete({ where: { id: invite.id } });
  await logActivity({
    userId: byUserId,
    entityType: "Invitation",
    entityId: invitationId,
    action: "invite_revoked",
    metadata: { email: invite.email },
  });
}

// --- Acceptance ---

export type AcceptInvitationInput = {
  token: string;
  name: string;
  password: string;
};

export type AcceptInvitationResult = {
  userId: string;
  email: string;
  companySubdomain: string;
};

export async function acceptInvitation(
  input: AcceptInvitationInput,
): Promise<AcceptInvitationResult> {
  if (input.password.length < 10) {
    throw new TeamServiceError("PASSWORD_TOO_SHORT", "Password must be at least 10 characters");
  }

  // Look up the invitation without tenant context — the invitee doesn't have
  // a session yet and we route them to the right tenant by reading the
  // invitation's companyId.
  const invite = await db.$raw.invitation.findUnique({
    where: { token: input.token },
    select: {
      id: true,
      companyId: true,
      email: true,
      name: true,
      roles: true,
      expiresAt: true,
      acceptedAt: true,
      company: { select: { subdomain: true } },
    },
  });
  if (!invite) {
    throw new TeamServiceError("INVITATION_INVALID", "Invalid invitation link");
  }
  if (invite.acceptedAt) {
    throw new TeamServiceError("INVITATION_USED", "This invitation has already been used");
  }
  if (invite.expiresAt < new Date()) {
    throw new TeamServiceError("INVITATION_EXPIRED", "This invitation has expired");
  }

  // Email might already have a User now (race against another signup).
  const existingUser = await db.$raw.user.findUnique({
    where: { email: invite.email },
    select: { id: true },
  });
  if (existingUser) {
    throw new TeamServiceError(
      "EMAIL_TAKEN",
      "An account with that email was created elsewhere — contact your admin",
    );
  }

  const passwordHash = await bcrypt.hash(input.password, 12);

  const user = await db.$raw.$transaction(async (tx) => {
    const newUser = await tx.user.create({
      data: {
        email: invite.email,
        name: input.name.trim() || invite.name || invite.email,
        passwordHash,
        roles: invite.roles,
        companyId: invite.companyId,
      },
    });
    await tx.invitation.update({
      where: { id: invite.id },
      data: { acceptedAt: new Date() },
    });
    return newUser;
  });

  // Log activity inside the tenant context (the new user themselves is the actor).
  await runWithTenantContext({ kind: "tenant", companyId: invite.companyId }, () =>
    logActivity({
      userId: user.id,
      entityType: "Invitation",
      entityId: invite.id,
      action: "invite_accepted",
      metadata: { email: invite.email, roles: invite.roles },
    }),
  );

  return {
    userId: user.id,
    email: user.email,
    companySubdomain: invite.company.subdomain,
  };
}

export async function getInvitationByToken(token: string) {
  const invite = await db.$raw.invitation.findUnique({
    where: { token },
    select: {
      id: true,
      email: true,
      name: true,
      roles: true,
      expiresAt: true,
      acceptedAt: true,
      company: { select: { name: true, subdomain: true } },
      invitedBy: { select: { name: true, email: true } },
    },
  });
  return invite;
}
