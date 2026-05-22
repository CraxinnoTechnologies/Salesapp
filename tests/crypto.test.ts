import { beforeAll, describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";

beforeAll(() => {
  process.env.CREDENTIAL_MASTER_KEY = randomBytes(32).toString("hex");
  process.env.CREDENTIAL_KEY_VERSION = "1";
});

describe("encryptString / decryptString", () => {
  it("round-trips arbitrary text", async () => {
    const { encryptString, decryptString } = await import("@/lib/crypto");
    const plain = "Production DB password: hunter2!@#";
    const ct = encryptString(plain);
    expect(ct.value).not.toContain("hunter2");
    expect(ct.keyVersion).toBe(1);
    expect(decryptString(ct)).toBe(plain);
  });

  it("produces a fresh IV every time (no deterministic ciphertext)", async () => {
    const { encryptString } = await import("@/lib/crypto");
    const a = encryptString("same plaintext");
    const b = encryptString("same plaintext");
    expect(a.value).not.toBe(b.value);
    expect(a.iv).not.toBe(b.iv);
  });

  it("rejects tampered ciphertext", async () => {
    const { encryptString, decryptString } = await import("@/lib/crypto");
    const ct = encryptString("hello");
    const tampered = { ...ct, value: Buffer.from("ZZZZ", "base64").toString("base64") };
    expect(() => decryptString(tampered)).toThrow(/decryption failed/i);
  });

  it("rejects ciphertext from a different key", async () => {
    const { encryptString, decryptString } = await import("@/lib/crypto");
    const ct = encryptString("secret");
    // Rotate the master key.
    process.env.CREDENTIAL_MASTER_KEY = randomBytes(32).toString("hex");
    expect(() => decryptString(ct)).toThrow(/decryption failed/i);
  });
});
