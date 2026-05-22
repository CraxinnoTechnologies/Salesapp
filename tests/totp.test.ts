import { beforeAll, describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";

beforeAll(() => {
  process.env.CREDENTIAL_MASTER_KEY = randomBytes(32).toString("hex");
  process.env.CREDENTIAL_KEY_VERSION = "1";
  process.env.TOTP_ISSUER = "Sales SaaS Test";
});

describe("TOTP enrollment + verify", () => {
  it("generates an otpauth URL + encrypted secret + base32 fallback", async () => {
    const { generateEnrollment } = await import("@/lib/totp");
    const e = generateEnrollment("alice@example.com");
    expect(e.otpauthUrl).toMatch(/^otpauth:\/\/totp\//);
    expect(e.base32Secret).toMatch(/^[A-Z2-7]+=*$/);
    expect(e.encryptedSecret.value).not.toContain(e.base32Secret);
  });

  it("verifies a code generated from the same secret", async () => {
    const { generateEnrollment, verifyCode } = await import("@/lib/totp");
    const OTPAuth = await import("otpauth");

    const e = generateEnrollment("alice@example.com");
    const totp = new OTPAuth.TOTP({
      issuer: "Sales SaaS Test",
      algorithm: "SHA1",
      digits: 6,
      period: 30,
      secret: OTPAuth.Secret.fromBase32(e.base32Secret),
    });
    const code = totp.generate();
    expect(verifyCode(e.encryptedSecret, code)).toBe(true);
  });

  it("rejects malformed codes", async () => {
    const { generateEnrollment, verifyCode } = await import("@/lib/totp");
    const e = generateEnrollment("alice@example.com");
    expect(verifyCode(e.encryptedSecret, "abc")).toBe(false);
    expect(verifyCode(e.encryptedSecret, "12345")).toBe(false);
    expect(verifyCode(e.encryptedSecret, "1234567")).toBe(false);
  });

  it("rejects valid-looking-but-wrong codes", async () => {
    const { generateEnrollment, verifyCode } = await import("@/lib/totp");
    const e = generateEnrollment("alice@example.com");
    expect(verifyCode(e.encryptedSecret, "000000")).toBe(false);
  });
});
