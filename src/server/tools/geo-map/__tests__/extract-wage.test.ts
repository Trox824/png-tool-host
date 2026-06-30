import { describe, it, expect, vi } from "vitest";
import { parseBodyRates, parseAnnex, extractWageZones } from "../extract-wage";

const BODY = `
Vùng I
(Đơn vị: đồng/tháng)
5.310.000
Vùng II
4.730.000
Vùng III
4.140.000
Vùng IV
3.700.000
`;

// Two provinces; commune lists wrap across lines; second province only lists Vùng III.
const ANNEX = `
1. Thành phố Hà Nội
- Vùng I, gồm các phường Hoàn Kiếm, Cửa Nam, Ba Đình,
Ngọc Hà, Giảng Võ
- Vùng II, gồm các xã Sóc Sơn, Đông Anh
2. Tỉnh Cà Mau
- Vùng III, gồm các phường An Xuyên, Tân Thành
`;

describe("parseBodyRates", () => {
  it("reads the four monthly VND rates", () => {
    expect(parseBodyRates(BODY)).toEqual({
      I: 5310000, II: 4730000, III: 4140000, IV: 3700000,
    });
  });

  it("warns when a zone is missing", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const partialBody = `
Vùng I
5.310.000
Vùng II
4.730.000
Vùng III
4.140.000
`;
    const result = parseBodyRates(partialBody);
    expect(result).toEqual({
      I: 5310000, II: 4730000, III: 4140000, IV: 0,
    });
    expect(warnSpy).toHaveBeenCalledWith("parseBodyRates: no rate found for Vùng IV");
    warnSpy.mockRestore();
  });
});

describe("parseAnnex", () => {
  const out = parseAnnex(ANNEX);
  it("keys provinces by normalized name", () => {
    expect(Object.keys(out).sort()).toEqual(["ca mau", "ha noi"]);
  });
  it("collects wrapped commune lists per zone", () => {
    expect(out["ha noi"].I).toEqual(["Hoàn Kiếm", "Cửa Nam", "Ba Đình", "Ngọc Hà", "Giảng Võ"]);
    expect(out["ha noi"].II).toEqual(["Sóc Sơn", "Đông Anh"]);
  });
  it("omits zones a province does not list", () => {
    expect(out["ca mau"].I).toBeUndefined();
    expect(out["ca mau"].III).toEqual(["An Xuyên", "Tân Thành"]);
  });

  it("splits Vietnamese conjunction 'và' correctly", () => {
    const annexWithAnd = `
1. Tỉnh Bến Tre
- Vùng I, gồm các xã An Xuyên, Tân Thành và Hòa Thành
`;
    const result = parseAnnex(annexWithAnd);
    expect(result["ben tre"].I).toEqual(["An Xuyên", "Tân Thành", "Hòa Thành"]);
    expect(result["ben tre"].I).toHaveLength(3);
  });
});

describe("extractWageZones", () => {
  it("combines rates + provinces", () => {
    const wz = extractWageZones(ANNEX, BODY, "Residual = lowest zone present.");
    expect(wz.rates.I).toBe(5310000);
    expect(wz.provinces["ha noi"].I?.[0]).toBe("Hoàn Kiếm");
    expect(wz.residualRule).toContain("Residual");
  });
});
