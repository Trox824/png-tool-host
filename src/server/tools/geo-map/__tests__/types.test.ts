import { describe, it, expect } from "vitest";
import { ZONES, residualZone, WageZonesSchema } from "../types";

describe("geo-map types", () => {
  it("ZONES is ordered highest-wage to lowest", () => {
    expect(ZONES).toEqual(["I", "II", "III", "IV"]);
  });

  it("residualZone returns the lowest-wage zone present", () => {
    expect(residualZone(["I", "III"])).toBe("III");
    expect(residualZone(["II"])).toBe("II");
    expect(residualZone([])).toBeNull();
  });

  it("WageZonesSchema accepts a valid object", () => {
    const ok = WageZonesSchema.safeParse({
      rates: { I: 5310000, II: 4730000, III: 4140000, IV: 3700000 },
      residualRule: "x",
      provinces: { "ha noi": { I: ["hoan kiem"] } },
    });
    expect(ok.success).toBe(true);
  });
});
