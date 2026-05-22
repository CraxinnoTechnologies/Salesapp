// 2FA enrollment + verify + grant. Used by the credentials reveal flow.
//
// Flow:
//   1. POST /trpc/twoFactor.beginEnrollment → returns otpauthUrl + base32 secret;
//      we persist an *unconfirmed* encrypted secret to the user (twoFactorEnabled
//      stays false). If the user bails, the pending secret is dead and we
//      overwrite it on the next attempt.
//   2. POST /trpc/twoFactor.confirmEnrollment(code) → verify code; flip
//      twoFactorEnabled=true and stamp twoFactorGrantedAt = now.
//   3. POST /trpc/twoFactor.grant(code) → verify code; stamp grantedAt = now.
//      Used as step-up before revealCredential.
//   4. POST /trpc/twoFactor.disable → clear everything.

import "server-only";

import { db } from "@/lib/db";
import { generateEnrollment, verifyCode } from "@/lib/totp";
import type { Ciphertext } from "@/lib/crypto";

export class TwoFactorError extends Error {
  constructor(
    public code: "NOT_ENROLLED" | "BAD_CODE" | "ALREADY_ENROLLED",
    message: string,
  ) {
    super(message);
    this.name = "TwoFactorError";
  }
}

function readSecret(user: {
  twoFactorSecret: string | null;
  twoFactorIv: string | null;
  twoFactorAuthTag: string | null;
  twoFactorKeyVer: number | null;
}): Ciphertext | null {
  if (!user.twoFactorSecret || !user.twoFactorIv || !user.twoFactorAuthTag || !user.twoFactorKeyVer) {
    return null;
  }
  return {
    value: user.twoFactorSecret,
    iv: user.twoFactorIv,
    authTag: user.twoFactorAuthTag,
    keyVersion: user.twoFactorKeyVer,
  };
}

export async function beginEnrollment(userId: string) {
  const user = await db.$raw.user.findUnique({
    where: { id: userId },
    select: { email: true, twoFactorEnabled: true },
  });
  if (!user) throw new TwoFactorError("NOT_ENROLLED", "User not found");
  if (user.twoFactorEnabled) {
    throw new TwoFactorError("ALREADY_ENROLLED", "2FA is already enabled — disable it first to re-enroll");
  }

  const material = generateEnrollment(user.email);

  await db.$raw.user.update({
    where: { id: userId },
    data: {
      twoFactorSecret: material.encryptedSecret.value,
      twoFactorIv: material.encryptedSecret.iv,
      twoFactorAuthTag: material.encryptedSecret.authTag,
      twoFactorKeyVer: material.encryptedSecret.keyVersion,
      // stays disabled until confirmEnrollment
      twoFactorEnabled: false,
      twoFactorGrantedAt: null,
    },
  });

  return {
    otpauthUrl: material.otpauthUrl,
    base32Secret: material.base32Secret,
  };
}

export async function confirmEnrollment(userId: string, code: string): Promise<void> {
  const user = await db.$raw.user.findUnique({
    where: { id: userId },
    select: {
      twoFactorEnabled: true,
      twoFactorSecret: true,
      twoFactorIv: true,
      twoFactorAuthTag: true,
      twoFactorKeyVer: true,
    },
  });
  if (!user) throw new TwoFactorError("NOT_ENROLLED", "User not found");

  const cipher = readSecret(user);
  if (!cipher) throw new TwoFactorError("NOT_ENROLLED", "Start enrollment first");

  if (!verifyCode(cipher, code)) {
    throw new TwoFactorError("BAD_CODE", "Code didn't match — try again");
  }

  await db.$raw.user.update({
    where: { id: userId },
    data: {
      twoFactorEnabled: true,
      twoFactorGrantedAt: new Date(),
    },
  });
}

/** Verifies a TOTP code and stamps the grant timestamp. Returns true on success. */
export async function grant(userId: string, code: string): Promise<boolean> {
  const user = await db.$raw.user.findUnique({
    where: { id: userId },
    select: {
      twoFactorEnabled: true,
      twoFactorSecret: true,
      twoFactorIv: true,
      twoFactorAuthTag: true,
      twoFactorKeyVer: true,
    },
  });
  if (!user || !user.twoFactorEnabled) {
    throw new TwoFactorError("NOT_ENROLLED", "2FA isn't enabled on your account");
  }
  const cipher = readSecret(user);
  if (!cipher) throw new TwoFactorError("NOT_ENROLLED", "2FA secret missing — re-enroll");

  if (!verifyCode(cipher, code)) {
    throw new TwoFactorError("BAD_CODE", "Code didn't match — try again");
  }

  await db.$raw.user.update({
    where: { id: userId },
    data: { twoFactorGrantedAt: new Date() },
  });
  return true;
}

export async function disable(userId: string): Promise<void> {
  await db.$raw.user.update({
    where: { id: userId },
    data: {
      twoFactorEnabled: false,
      twoFactorSecret: null,
      twoFactorIv: null,
      twoFactorAuthTag: null,
      twoFactorKeyVer: null,
      twoFactorGrantedAt: null,
    },
  });
}

export async function getStatus(userId: string) {
  const user = await db.$raw.user.findUnique({
    where: { id: userId },
    select: { twoFactorEnabled: true, twoFactorGrantedAt: true },
  });
  if (!user) return { enabled: false, grantedAt: null };
  return { enabled: user.twoFactorEnabled, grantedAt: user.twoFactorGrantedAt };
}
