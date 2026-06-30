import { describe, it, expect } from "vitest";
import { normalizeMaterialCode, buildMaterialResolver } from "~/server/tools/master-data/resolve-material";

describe("normalizeMaterialCode", () => {
  it("re-inserts hyphen and preserves leading zeros", () => {
    expect(normalizeMaterialCode("TRIM21")).toBe("TRIM-21");
    expect(normalizeMaterialCode("TRIM-21")).toBe("TRIM-21");
    expect(normalizeMaterialCode("YRN03")).toBe("YRN-03");
    expect(normalizeMaterialCode("FAB77")).toBe("FAB-77");
  });
  it("blank = null", () => { expect(normalizeMaterialCode("")).toBeNull(); });
});

describe("buildMaterialResolver", () => {
  it("assigns deterministic MAT ids and keeps desc", () => {
    const { master, resolve } = buildMaterialResolver([
      { code: "FAB77", desc: "Poly mesh fabric" },
      { code: "FAB-77", desc: "Poly mesh fabric" },
      { code: "TRIM09", desc: "Metal buckle" },
    ]);
    expect(master.map((m) => `${m.master_id}:${m.canonical_code}`)).toEqual([
      "MAT-0001:FAB-77", "MAT-0002:TRIM-09",
    ]);
    expect(resolve("FAB77").masterId).toBe("MAT-0001");
    expect(resolve("FAB77").rule).toBe("normalized_code");
  });
});
