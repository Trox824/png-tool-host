import { describe, it, expect } from "vitest";
import { buildMatchReport } from "../report";
import type { CommuneFile, CommuneMatch } from "../types";

const files: CommuneFile[] = [{
  provinceId: "01", provinceName: "Hà Nội",
  wards: [
    { id: "a", name: "A", type: "Xã", area: 1, population: 1, density: 1, center: [0, 0], polygons: [] },
    { id: "b", name: "B", type: "Xã", area: 1, population: 1, density: 1, center: [0, 0], polygons: [] },
  ],
}];
const matches: CommuneMatch[] = [
  { provinceId: "01", communeId: "a", zone: "I", wageMonthly: 5310000, matchMethod: "exact", confidence: 1 },
  { provinceId: "01", communeId: "b", zone: "IV", wageMonthly: 3700000, matchMethod: "residual", confidence: 0.3 },
];

describe("buildMatchReport", () => {
  const r = buildMatchReport(files, matches, ["rule one"]);
  it("counts totals, methods, residual, and per-province rate", () => {
    expect(r.total).toBe(2);
    expect(r.byMethod.exact).toBe(1);
    expect(r.residual).toBe(1);
    expect(r.unmatched).toBe(0);
    expect(r.perProvince[0]).toMatchObject({ provinceId: "01", total: 2, matched: 1, residual: 1, rate: 0.5 });
    expect(r.rules).toContain("rule one");
  });
});
