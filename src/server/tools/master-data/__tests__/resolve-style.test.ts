import { describe, it, expect } from "vitest";
import { normalizeStyle, buildStyleResolver } from "~/server/tools/master-data/resolve-style";

describe("normalizeStyle", () => {
  it("collapses the ST family into one canonical", () => {
    for (const v of ["ST-1024", "ST1024", "STYLE 1024", "ST 1024", "st-1024", "STYLE-1024"]) {
      expect(normalizeStyle(v)).toBe("ST-1024");
    }
  });
  it("collapses the DCT-4420 family (incl DC T4420 / STYLE T4420)", () => {
    for (const v of ["dct-4420", "DCT 4420", "DCT4420", "DC T4420", "STYLE T4420", "STYLE-T4420"]) {
      expect(normalizeStyle(v)).toBe("DCT-4420");
    }
  });
  it("never infers a style from a bare number", () => {
    expect(normalizeStyle("2025")).toBeNull();
  });
  it("blank = null", () => { expect(normalizeStyle("")).toBeNull(); });
});

describe("buildStyleResolver", () => {
  it("assigns deterministic STYLE ids and resolves variants to one id", () => {
    const { master, resolve } = buildStyleResolver(["ST 1024", "STYLE-1024", "DC T4420"]);
    expect(master.map((m) => m.canonical_style)).toEqual(["DCT-4420", "ST-1024"]);
    expect(master[0]?.master_id).toBe("STYLE-0001");
    expect(resolve("ST1024").masterId).toBe(resolve("STYLE 1024").masterId);
    expect(resolve("ST1024").rule).toBe("normalized_code");
    expect(resolve("2025").rule).toBe("unmatched");
  });
});
