import { describe, it, expect } from "vitest";
import { matchProvince } from "../match";
import type { CommuneFile, WageZones } from "../types";

const wage: WageZones = {
  rates: { I: 5310000, II: 4730000, III: 4140000, IV: 3700000 },
  residualRule: "lowest present",
  provinces: {
    "ha noi": { I: ["Ba Đình"], IV: ["Sóc Sơn"] },
    "ca mau": { III: ["Ba Đình"] }, // same commune NAME, different province
  },
};

const haNoi: CommuneFile = {
  provinceId: "01",
  provinceName: "Hà Nội",
  wards: [
    { id: "c1", name: "Phường Ba Đình", type: "Phường", area: 1, population: 10, density: 10, center: [0, 0], polygons: [] },
    { id: "c2", name: "Xã Mỹ Đình", type: "Xã", area: 1, population: 5, density: 5, center: [0, 0], polygons: [] },
  ],
};

describe("matchProvince", () => {
  const res = matchProvince(haNoi, wage);
  it("matches a commune to the zone listed in ITS province (not another province)", () => {
    const m = res.find((r) => r.communeId === "c1")!;
    expect(m.zone).toBe("I"); // Hà Nội lists Ba Đình under I; Cà Mau's III is ignored
    expect(m.matchMethod).toBe("exact");
    expect(m.wageMonthly).toBe(5310000);
  });
  it("falls back to the province's lowest-wage present zone when unlisted", () => {
    const m = res.find((r) => r.communeId === "c2")!;
    expect(m.zone).toBe("IV"); // lowest present in Hà Nội is IV
    expect(m.matchMethod).toBe("residual");
    expect(m.wageMonthly).toBe(3700000);
  });
});
