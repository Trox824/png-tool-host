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
    // eslint-disable-next-line @typescript-eslint/no-empty-function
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

// ── Regression tests for I1, I3, and province-name artifact filter ────────────

describe("I1 – semicolon sub-list split", () => {
  it("splits semicolon-separated sub-lists and strips leading unit phrase after ';'", () => {
    const ann = `
1. Thành phố Hải Phòng
- Vùng I, gồm các phường Nhị Chiểu; các xã An Hưng, An Khánh
`;
    const result = parseAnnex(ann);
    expect(result["hai phong"].I).toEqual(["Nhị Chiểu", "An Hưng", "An Khánh"]);
  });

  it("handles multiple semicolon segments within one zone", () => {
    const ann = `
1. Thành phố Hồ Chí Minh
- Vùng II, gồm các phường Bà Rịa, Tam Long và các xã Thạnh An; các xã Kim Long, Châu Đức
`;
    const result = parseAnnex(ann);
    expect(result["ho chi minh"].II).toEqual(["Bà Rịa", "Tam Long", "Thạnh An", "Kim Long", "Châu Đức"]);
  });
});

describe("I3 – digit-artifact strip", () => {
  it("strips a mid-word standalone digit (page-number artifact)", () => {
    const ann = `
1. Tỉnh Đồng Nai
- Vùng I, gồm các xã Nhơn 8 Trạch, Hợp 4 Tiến, An Vân
`;
    const result = parseAnnex(ann);
    expect(result["dong nai"].I).toEqual(["Nhơn Trạch", "Hợp Tiến", "An Vân"]);
  });

  it("strips a leading standalone digit but preserves trailing digits in legitimate names", () => {
    const ann = `
1. Tỉnh Lâm Đồng
- Vùng II, gồm các phường 1 Bảo Lộc, 2 Bảo Lộc, Đà Lạt
- Vùng III, gồm các xã Tân Phước 1, Tân Phước 2
`;
    const result = parseAnnex(ann);
    // Leading-digit artifacts stripped
    expect(result["lam dong"].II).toEqual(["Bảo Lộc", "Bảo Lộc", "Đà Lạt"]);
    // Trailing digits in legitimate names preserved
    expect(result["lam dong"].III).toEqual(["Tân Phước 1", "Tân Phước 2"]);
  });
});

describe("I2 / province-name artifact filter", () => {
  it("removes a province name that appears as a commune in a different province", () => {
    const ann = `
1. Tỉnh Lâm Đồng
- Vùng II, gồm các phường Đà Lạt, Bảo Lộc và xã Tuyên Quang
2. Tỉnh Tuyên Quang
- Vùng III, gồm các phường Mỹ Lâm, Minh Xuân
`;
    const result = parseAnnex(ann);
    // "Tuyên Quang" is a province key → must not appear in lam dong's commune list
    expect(result["lam dong"].II).not.toContain("Tuyên Quang");
    expect(result["lam dong"].II).toEqual(["Đà Lạt", "Bảo Lộc"]);
    // Tuyên Quang province communes are unaffected
    expect(result["tuyen quang"].III).toEqual(["Mỹ Lâm", "Minh Xuân"]);
  });

  it("two-province fixture: communes do not bleed across province boundaries", () => {
    const ann = `
1. Tỉnh Nghệ An
- Vùng II, gồm các phường Hoàng Mai, Cửa Lò
- Vùng III, gồm các xã Diễn Châu, Nam Đàn
2. Tỉnh Hà Tĩnh
- Vùng III, gồm các phường Thành Sen, Trần Phú
- Vùng IV, gồm các xã, phường còn lại.
`;
    const result = parseAnnex(ann);
    // Province 1 communes must not appear in province 2 and vice versa
    const ngheAnCommunes = [
      ...(result["nghe an"].II ?? []),
      ...(result["nghe an"].III ?? []),
    ];
    const haTinhCommunes = [
      ...(result["ha tinh"].III ?? []),
    ];
    // No cross-bleed
    for (const c of ngheAnCommunes) {
      expect(haTinhCommunes).not.toContain(c);
    }
    for (const c of haTinhCommunes) {
      expect(ngheAnCommunes).not.toContain(c);
    }
    expect(result["nghe an"].II).toEqual(["Hoàng Mai", "Cửa Lò"]);
    expect(result["nghe an"].III).toEqual(["Diễn Châu", "Nam Đàn"]);
    expect(result["ha tinh"].III).toEqual(["Thành Sen", "Trần Phú"]);
    expect(result["ha tinh"].IV).toBeUndefined(); // còn lại → empty list → zone omitted
  });
});
