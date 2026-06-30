import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

describe("built communes.geojson", () => {
  const fc = JSON.parse(readFileSync(resolve(process.cwd(), "public/geo/communes.geojson"), "utf8"));
  it("is one FeatureCollection of ~3,300 communes", () => {
    expect(fc.type).toBe("FeatureCollection");
    expect(fc.features.length).toBeGreaterThan(2500);
  });
  it("features carry zone + wage + population props", () => {
    const p = fc.features[0].properties;
    expect(p).toHaveProperty("zone");
    expect(p).toHaveProperty("wageMonthly");
    expect(p).toHaveProperty("population");
  });
});
