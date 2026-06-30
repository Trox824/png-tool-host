import { describe, it, expect } from "vitest";
import { enrichCommunes } from "../enrich";
import type { CommuneFile, CommuneMatch } from "../types";

const files: CommuneFile[] = [{
  provinceId: "01", provinceName: "Hà Nội",
  wards: [{ id: "c1", name: "Phường Ba Đình", type: "Phường", area: 9, population: 100, density: 11, center: [105, 21], polygons: [[[[105, 21], [105.1, 21], [105.1, 21.1], [105, 21]]]] }],
}];
const matches: CommuneMatch[] = [{ provinceId: "01", communeId: "c1", zone: "I", wageMonthly: 5310000, matchMethod: "exact", confidence: 1 }];

describe("enrichCommunes", () => {
  const feats = enrichCommunes(files, matches);
  it("produces one Feature per ward with joined props", () => {
    expect(feats).toHaveLength(1);
    const f = feats[0];
    expect(f.type).toBe("Feature");
    expect(f.geometry.type).toBe("MultiPolygon");
    expect(f.properties).toMatchObject({
      communeId: "c1", province: "Hà Nội", zone: "I", wageMonthly: 5310000, population: 100, matchMethod: "exact",
    });
  });
});
