// AES-256-GCM symmetric encryption primitives.
//
// This file is the only place that touches CREDENTIAL_MASTER_KEY. Consumed by:
//   - server/services/credentials.ts (project credentials)
//   - server/services/totp.ts (user 2FA secret at rest)
//
// CLAUDE.md invariant #2: decrypted values never appear in logs, errors,
// list-endpoint responses, telemetry, client props, or anywhere they could
// leak. Throw on tamper, return as Buffer/string only to direct callers.
//
// Key rotation: each ciphertext carries a `keyVersion`. To rotate, increment
// CREDENTIAL_KEY_VERSION + add the new key to the resolver below; old
// ciphertexts still decrypt under their original version until re-encrypted.

import "server-only";

import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const IV_BYTES = 12; // GCM standard
const KEY_BYTES = 32; // AES-256

export type Ciphertext = {
  value: string; // base64 ciphertext
  iv: string; // base64 IV
  authTag: string; // base64 auth tag
  keyVersion: number;
};

function loadKey(version: number): Buffer {
  // v1 is the active key. Later versions live in CREDENTIAL_MASTER_KEY_V2,
  // CREDENTIAL_MASTER_KEY_V3, etc. Old ciphertexts still decrypt as long as
  // their version's key remains in env.
  const envName = version === 1 ? "CREDENTIAL_MASTER_KEY" : `CREDENTIAL_MASTER_KEY_V${version}`;
  const hex = process.env[envName];
  if (!hex) {
    throw new Error(`Encryption key ${envName} is not configured`);
  }
  const key = Buffer.from(hex, "hex");
  if (key.length !== KEY_BYTES) {
    throw new Error(`${envName} must be ${KEY_BYTES * 2} hex chars (got ${hex.length})`);
  }
  return key;
}

export function currentKeyVersion(): number {
  const v = parseInt(process.env.CREDENTIAL_KEY_VERSION ?? "1", 10);
  return Number.isFinite(v) && v > 0 ? v : 1;
}

export function encryptString(plaintext: string): Ciphertext {
  const version = currentKeyVersion();
  const key = loadKey(version);
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return {
    value: encrypted.toString("base64"),
    iv: iv.toString("base64"),
    authTag: authTag.toString("base64"),
    keyVersion: version,
  };
}

export function decryptString(input: Ciphertext): string {
  const key = loadKey(input.keyVersion);
  const decipher = createDecipheriv(
    ALGORITHM,
    key,
    Buffer.from(input.iv, "base64"),
  );
  decipher.setAuthTag(Buffer.from(input.authTag, "base64"));
  try {
    const plaintext = Buffer.concat([
      decipher.update(Buffer.from(input.value, "base64")),
      decipher.final(),
    ]);
    return plaintext.toString("utf8");
  } catch {
    // Wrong key or tampered ciphertext — never expose details.
    throw new Error("Decryption failed");
  }
}
