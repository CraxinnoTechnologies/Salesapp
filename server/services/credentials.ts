// Credentials service. The ONLY file that decrypts ProjectCredential values.
//
// CLAUDE.md invariant #2:
//   - All reads/writes of `ProjectCredential.encryptedValue` go through here.
//   - Decrypted values never appear in: logs, error messages, list responses,
//     telemetry, client-side props, or any wire-bound payload that isn't the
//     direct response to a reveal call.
//   - Every reveal writes a CredentialAccessLog row.
//   - Every reveal requires a valid 2FA grant in the session.
//
// 2FA grant: when a user passes a TOTP check (see twoFactor router), we
// stamp `User.twoFactorGrantedAt` with a timestamp. Reveal calls check the
// stamp is within REVEAL_WINDOW_MS. The grant is per-user, not per-credential
// — once granted, subsequent reveals within the window skip the prompt.

import "server-only";

import { db } from "@/lib/db";
import {
  currentKeyVersion,
  decryptString,
  encryptString,
  type Ciphertext,
} from "@/lib/crypto";

const REVEAL_WINDOW_MS = 10 * 60 * 1000; // 10 minutes

export type CredentialInput = {
  projectId: string;
  label: string;
  type: string; // 'login' | 'api_key' | 'ssh' | 'database' | 'other'
  value: string; // plaintext (never persisted as-is)
  notes?: string;
  addedById: string;
};

export class CredentialServiceError extends Error {
  constructor(
    public code:
      | "PROJECT_NOT_IN_TENANT"
      | "CREDENTIAL_NOT_FOUND"
      | "TWO_FA_REQUIRED"
      | "TWO_FA_NOT_ENROLLED"
      | "INVALID_INPUT",
    message: string,
  ) {
    super(message);
    this.name = "CredentialServiceError";
  }
}

async function assertProjectInTenant(projectId: string, companyId: string): Promise<void> {
  const project = await db.$raw.project.findFirst({
    where: { id: projectId, companyId },
    select: { id: true },
  });
  if (!project) {
    throw new CredentialServiceError("PROJECT_NOT_IN_TENANT", "Project not found");
  }
}

// --- Listing (NEVER includes decrypted value) ---

export async function listCredentials(projectId: string, companyId: string) {
  await assertProjectInTenant(projectId, companyId);
  return db.$raw.projectCredential.findMany({
    where: { projectId },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      label: true,
      type: true,
      notes: true,
      keyVersion: true,
      createdAt: true,
      updatedAt: true,
      addedBy: { select: { id: true, name: true } },
      _count: { select: { accessLogs: true } },
      // encryptedValue / encryptedIv / encryptedAuthTag intentionally omitted
    },
  });
}

// --- Add (encrypts before persisting) ---

export async function addCredential(input: CredentialInput, companyId: string) {
  await assertProjectInTenant(input.projectId, companyId);
  if (!input.value) {
    throw new CredentialServiceError("INVALID_INPUT", "Credential value is required");
  }

  const ct = encryptString(input.value);

  const created = await db.$raw.projectCredential.create({
    data: {
      projectId: input.projectId,
      label: input.label.trim(),
      type: input.type.trim(),
      encryptedValue: ct.value,
      encryptedIv: ct.iv,
      encryptedAuthTag: ct.authTag,
      keyVersion: ct.keyVersion,
      notes: input.notes?.trim() || null,
      addedById: input.addedById,
    },
    select: {
      id: true,
      label: true,
      type: true,
      notes: true,
      createdAt: true,
    },
  });

  // No activity-log entry here on purpose — we already write a dedicated
  // access log on every reveal, and adding a credential is itself
  // visible via the projectCredential row.
  return created;
}

// --- Reveal (2FA-gated, writes access log) ---

export type RevealContext = {
  userId: string;
  ipAddress: string | null;
  userAgent: string | null;
};

export type RevealResult = {
  /** Decrypted value — present only when the caller passed all checks. */
  value: string;
};

export async function revealCredential(
  credentialId: string,
  companyId: string,
  ctx: RevealContext,
): Promise<RevealResult> {
  const user = await db.$raw.user.findUnique({
    where: { id: ctx.userId },
    select: { id: true, twoFactorEnabled: true, twoFactorGrantedAt: true, companyId: true },
  });
  if (!user) throw new CredentialServiceError("TWO_FA_NOT_ENROLLED", "Sign in required");
  if (!user.twoFactorEnabled) {
    throw new CredentialServiceError(
      "TWO_FA_NOT_ENROLLED",
      "Enroll 2FA in Settings → Security before viewing credentials",
    );
  }
  if (
    !user.twoFactorGrantedAt ||
    Date.now() - user.twoFactorGrantedAt.getTime() > REVEAL_WINDOW_MS
  ) {
    throw new CredentialServiceError("TWO_FA_REQUIRED", "Enter your 6-digit code to continue");
  }

  const credential = await db.$raw.projectCredential.findUnique({
    where: { id: credentialId },
    include: { project: { select: { companyId: true } } },
  });
  if (!credential || credential.project.companyId !== companyId) {
    throw new CredentialServiceError("CREDENTIAL_NOT_FOUND", "Credential not found");
  }

  const cipher: Ciphertext = {
    value: credential.encryptedValue,
    iv: credential.encryptedIv,
    authTag: credential.encryptedAuthTag,
    keyVersion: credential.keyVersion,
  };

  let plaintext: string;
  try {
    plaintext = decryptString(cipher);
  } catch {
    // Generic — never leak which credential, never leak crypto details.
    throw new CredentialServiceError("CREDENTIAL_NOT_FOUND", "Credential not available");
  }

  // Access log — write before returning so a slow logger can't be raced.
  await db.$raw.credentialAccessLog.create({
    data: {
      credentialId: credential.id,
      userId: ctx.userId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    },
  });

  // CLAUDE.md: never log plaintext.
  return { value: plaintext };
}

// --- Update (re-encrypts) ---

export type UpdateCredentialInput = {
  label?: string;
  type?: string;
  value?: string;
  notes?: string;
};

export async function updateCredential(
  credentialId: string,
  companyId: string,
  input: UpdateCredentialInput,
) {
  const existing = await db.$raw.projectCredential.findUnique({
    where: { id: credentialId },
    include: { project: { select: { companyId: true } } },
  });
  if (!existing || existing.project.companyId !== companyId) {
    throw new CredentialServiceError("CREDENTIAL_NOT_FOUND", "Credential not found");
  }

  const data: Record<string, unknown> = {};
  if (input.label) data.label = input.label.trim();
  if (input.type) data.type = input.type.trim();
  if (input.notes !== undefined) data.notes = input.notes?.trim() || null;
  if (input.value) {
    const ct = encryptString(input.value);
    data.encryptedValue = ct.value;
    data.encryptedIv = ct.iv;
    data.encryptedAuthTag = ct.authTag;
    data.keyVersion = ct.keyVersion;
  }

  await db.$raw.projectCredential.update({
    where: { id: credentialId },
    data,
  });
}

export async function deleteCredential(credentialId: string, companyId: string) {
  const existing = await db.$raw.projectCredential.findUnique({
    where: { id: credentialId },
    include: { project: { select: { companyId: true } } },
  });
  if (!existing || existing.project.companyId !== companyId) {
    throw new CredentialServiceError("CREDENTIAL_NOT_FOUND", "Credential not found");
  }
  await db.$raw.projectCredential.delete({ where: { id: credentialId } });
}

// --- Access log ---

export async function listAccessLog(credentialId: string, companyId: string) {
  const existing = await db.$raw.projectCredential.findUnique({
    where: { id: credentialId },
    include: { project: { select: { companyId: true } } },
  });
  if (!existing || existing.project.companyId !== companyId) {
    throw new CredentialServiceError("CREDENTIAL_NOT_FOUND", "Credential not found");
  }
  return db.$raw.credentialAccessLog.findMany({
    where: { credentialId },
    orderBy: { accessedAt: "desc" },
    take: 100,
    include: { user: { select: { id: true, name: true, email: true } } },
  });
}

// Re-export for routers
export { currentKeyVersion };
