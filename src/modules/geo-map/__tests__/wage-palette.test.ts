import { describe, it, expect } from "vitest";
import { zoneColor, ZONE_COLORS } from "../wage-palette";

describe("wage palette", () => {
  it("gives each zone a distinct color and null a neutral fallback", () => {
    const colors = new Set([ZONE_COLORS.I, ZONE_COLORS.II, ZONE_COLORS.III, ZONE_COLORS.IV]);
    expect(colors.size).toBe(4);
    expect(zoneColor("I")).toBe(ZONE_COLORS.I);
    expect(zoneColor(null)).toBe("#cccccc");
  });
});
