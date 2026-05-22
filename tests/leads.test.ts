import { describe, expect, it } from "vitest";

import { leadScopeForRoles } from "@/server/services/leads";
import { Role } from "@prisma/client";

describe("leadScopeForRoles", () => {
  it("returns 'all' for CompanyAdmin", () => {
    expect(leadScopeForRoles("u1", [Role.COMPANY_ADMIN])).toEqual({ kind: "all" });
  });

  it("returns 'all' for Manager", () => {
    expect(leadScopeForRoles("u1", [Role.MANAGER])).toEqual({ kind: "all" });
  });

  it("returns 'all' for SuperAdmin (impersonation)", () => {
    expect(leadScopeForRoles("u1", [Role.SUPER_ADMIN])).toEqual({ kind: "all" });
  });

  it("returns 'own' scope for SalesRep with their userId", () => {
    expect(leadScopeForRoles("u1", [Role.SALES_REP])).toEqual({
      kind: "own",
      userId: "u1",
    });
  });

  it("returns 'all' when a user holds both SalesRep and Manager", () => {
    // Manager wins — see spec table.
    expect(leadScopeForRoles("u1", [Role.SALES_REP, Role.MANAGER])).toEqual({ kind: "all" });
  });

  it("returns 'none' for TeamMember (no lead access)", () => {
    expect(leadScopeForRoles("u1", [Role.TEAM_MEMBER])).toEqual({ kind: "none" });
  });

  it("returns 'none' for Client", () => {
    expect(leadScopeForRoles("u1", [Role.CLIENT])).toEqual({ kind: "none" });
  });
});
