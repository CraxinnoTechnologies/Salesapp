// TOTP (RFC 6238) primitives via the maintained `otpauth` library.
//
// Used as step-up authentication for credential reveal (spec §3.4 + §9.3).
// The secret is encrypted at rest with the same AES-256-GCM machinery used
// for project credentials — never store the raw secret.

import "server-only";

import * as OTPAuth from "otpauth";

import { decryptString, encryptString, type Ciphertext } from "@/lib/crypto";

const ISSUER_DEFAULT = "Sales SaaS";
const STEP_SECONDS = 30;
const WINDOW = 1; // ±1 step (~30s) tolerance for clock drift

function issuer(): string {
  return process.env.TOTP_ISSUER ?? ISSUER_DEFAULT;
}

export type EnrollmentMaterial = {
  /** Encrypted secret to persist on User.twoFactorSecret. */
  encryptedSecret: Ciphertext;
  /** otpauth:// URL for QR-code generation. Show to user once during enroll. */
  otpauthUrl: string;
  /** Base32 secret string — display as a fallback for users without a camera. */
  base32Secret: string;
};

export function generateEnrollment(userLabel: string): EnrollmentMaterial {
  // 20 random bytes → 32 chars base32. Matches the strong-secret recommendation
  // in RFC 6238 §5.1.
  const secret = new OTPAuth.Secret({ size: 20 });
  const totp = new OTPAuth.TOTP({
    issuer: issuer(),
    label: userLabel,
    algorithm: "SHA1",
    digits: 6,
    period: STEP_SECONDS,
    secret,
  });

  return {
    encryptedSecret: encryptString(secret.base32),
    otpauthUrl: totp.toString(),
    base32Secret: secret.base32,
  };
}

export function verifyCode(encryptedSecret: Ciphertext, code: string): boolean {
  const trimmed = code.replace(/\s+/g, "");
  if (!/^\d{6}$/.test(trimmed)) return false;

  let base32: string;
  try {
    base32 = decryptString(encryptedSecret);
  } catch {
    return false;
  }

  const totp = new OTPAuth.TOTP({
    issuer: issuer(),
    algorithm: "SHA1",
    digits: 6,
    period: STEP_SECONDS,
    secret: OTPAuth.Secret.fromBase32(base32),
  });

  const delta = totp.validate({ token: trimmed, window: WINDOW });
  return delta !== null;
}
