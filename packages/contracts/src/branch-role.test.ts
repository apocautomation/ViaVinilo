import { describe, expect, it } from "vitest";
import { branchRoleError } from "./auth";
import { jobBranch } from "./pickup";

describe("usuario de sucursal (D-133)", () => {
  it("D-133: un pedido es de la sucursal donde se retira; sin elección, de donde se produce", () => {
    expect(jobBranch({ pickupBranch: "chile", sectorCode: "DTF" })).toBe("chile");
    expect(jobBranch({ pickupBranch: "san-juan", sectorCode: "CALANDRADO" })).toBe("san-juan");
    expect(jobBranch({ pickupBranch: null, sectorCode: "DTF_UV" })).toBe("san-juan");
    expect(jobBranch({ pickupBranch: null, sectorCode: "TPU" })).toBe("san-juan");
    expect(jobBranch({ pickupBranch: null, sectorCode: "LATEX" })).toBe("chile");
    expect(jobBranch({ pickupBranch: "otra", sectorCode: "SUBLIMACION" })).toBe("chile");
  });

  it("D-133: el rol Sucursal va solo y con la sucursal elegida", () => {
    expect(branchRoleError(["BRANCH"], "chile")).toBeNull();
    expect(branchRoleError(["BRANCH"], "san-juan")).toBeNull();
    expect(branchRoleError(["BRANCH"], null)).toBe("Elegí la sucursal");
    expect(branchRoleError(["BRANCH", "ATTENTION"], "chile")).toMatch(/va solo/);
    expect(branchRoleError(["OWNER"], null)).toBeNull();
    expect(branchRoleError(["PRODUCTION", "ATTENTION"], undefined)).toBeNull();
  });
});
