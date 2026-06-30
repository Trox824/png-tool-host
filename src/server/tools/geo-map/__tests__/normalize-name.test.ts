import { describe, it, expect } from "vitest";
import { normalizeName } from "../normalize-name";

describe("normalizeName", () => {
  it("strips diacritics including đ", () => {
    expect(normalizeName("Ba Đình")).toBe("ba dinh");
    expect(normalizeName("Đống Đa")).toBe("dong da");
  });
  it("removes leading admin prefixes", () => {
    expect(normalizeName("Phường Cửa Nam")).toBe("cua nam");
    expect(normalizeName("Xã An Khánh")).toBe("an khanh");
    expect(normalizeName("Thành phố Hà Nội")).toBe("ha noi");
    expect(normalizeName("Tỉnh Cà Mau")).toBe("ca mau");
  });
  it("collapses whitespace and drops punctuation", () => {
    expect(normalizeName("  Văn Miếu - Quốc Tử Giám ")).toBe("van mieu quoc tu giam");
  });
  it("does not strip a prefix word that is part of the name body", () => {
    expect(normalizeName("Tân Phú")).toBe("tan phu");
  });
});
