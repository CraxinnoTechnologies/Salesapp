import { describe, expect, it, beforeAll } from "vitest";

beforeAll(() => {
  process.env.NEXT_PUBLIC_ROOT_DOMAIN = "yoursite.com";
  process.env.NEXT_PUBLIC_ADMIN_SUBDOMAIN = "admin";
});

describe("parseHost", () => {
  it("classifies the apex domain as marketing", async () => {
    const { parseHost } = await import("@/lib/tenant");
    expect(parseHost("yoursite.com").kind).toBe("marketing");
    expect(parseHost("www.yoursite.com").kind).toBe("marketing");
  });

  it("classifies the admin subdomain as admin", async () => {
    const { parseHost } = await import("@/lib/tenant");
    expect(parseHost("admin.yoursite.com").kind).toBe("admin");
  });

  it("classifies arbitrary subdomains as tenant with the subdomain slug", async () => {
    const { parseHost } = await import("@/lib/tenant");
    const result = parseHost("acme.yoursite.com");
    expect(result).toEqual({ kind: "tenant", subdomain: "acme" });
  });

  it("classifies reserved subdomains as reserved", async () => {
    const { parseHost } = await import("@/lib/tenant");
    for (const reserved of ["www", "app", "api", "auth", "mail", "static", "assets"]) {
      const result = parseHost(`${reserved}.yoursite.com`);
      // www is normalised to marketing; everything else lands on reserved.
      if (reserved === "www") {
        expect(result.kind).toBe("marketing");
      } else {
        expect(result.kind).toBe("reserved");
      }
    }
  });

  it("supports localhost-style tenant hosts during development", async () => {
    const { parseHost } = await import("@/lib/tenant");
    expect(parseHost("localhost:3000").kind).toBe("marketing");
    expect(parseHost("acme.localhost:3000")).toEqual({ kind: "tenant", subdomain: "acme" });
  });

  it("rejects invalid tenant slugs at signup", async () => {
    const { isValidTenantSubdomain } = await import("@/lib/tenant");
    expect(isValidTenantSubdomain("acme")).toBe(true);
    expect(isValidTenantSubdomain("acme-co")).toBe(true);
    expect(isValidTenantSubdomain("-acme")).toBe(false);
    expect(isValidTenantSubdomain("acme-")).toBe(false);
    expect(isValidTenantSubdomain("Acme")).toBe(false);
    expect(isValidTenantSubdomain("admin")).toBe(false);
    expect(isValidTenantSubdomain("a".repeat(64))).toBe(false);
  });
});
