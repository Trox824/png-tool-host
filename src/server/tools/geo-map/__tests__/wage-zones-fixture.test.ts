import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { WageZonesSchema } from "../types";

describe("committed wage_zones.json", () => {
  const wz = WageZonesSchema.parse(
    JSON.parse(readFileSync(resolve(process.cwd(), "data/geo/wage_zones.json"), "utf8")),
  );
  it("has the four verified rates", () => {
    expect(wz.rates).toEqual({ I: 5310000, II: 4730000, III: 4140000, IV: 3700000 });
  });
  it("covers ~34 provinces including Hà Nội and Cà Mau", () => {
    expect(Object.keys(wz.provinces).length).toBeGreaterThanOrEqual(30);
    expect(wz.provinces["ha noi"]).toBeDefined();
    expect(wz.provinces["ca mau"]).toBeDefined();
  });
});
