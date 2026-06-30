import { describe, it, expect } from "vitest";
import { simplifyFeature } from "../simplify";
import type { CommuneFeature } from "../enrich";

function vertexCount(f: CommuneFeature): number {
  return f.geometry.coordinates.flat(2).length;
}

const dense: CommuneFeature = {
  type: "Feature",
  properties: { communeId: "x", name: "x", province: "p", provinceId: "01", zone: "I", wageMonthly: 1, population: 1, density: 1, area: 1, matchMethod: "exact" },
  geometry: { type: "MultiPolygon", coordinates: [[[
    [0, 0], [0.0001, 0.0002], [0.0002, 0], [0.3, 0], [0.6, 0.001], [0.9, 0], [1, 1], [0, 1], [0, 0],
  ]]] },
};

describe("simplifyFeature", () => {
  it("does not increase vertex count and keeps properties", () => {
    const before = vertexCount(dense);
    const after = simplifyFeature(dense, 0.05);
    expect(vertexCount(after)).toBeLessThanOrEqual(before);
    expect(after.properties.communeId).toBe("x");
  });
});
