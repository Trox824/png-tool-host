import { describe, it, expect } from "vitest";
import {
  normalizeQuantity, normalizePrice, normalizeCurrency, normalizeDate,
  normalizeText, normalizeStatus, normalizeLine, normalizeUom,
} from "~/server/tools/master-data/normalize";

describe("normalizeQuantity", () => {
  it("strips thousands commas, units, spaces, .0", () => {
    expect(normalizeQuantity("2,400")).toBe(2400);
    expect(normalizeQuantity("12,000")).toBe(12000);
    expect(normalizeQuantity("12000 pcs")).toBe(12000);
    expect(normalizeQuantity(" 5000 ")).toBe(5000);
    expect(normalizeQuantity("8000.0")).toBe(8000);
    expect(normalizeQuantity("8000")).toBe(8000);
  });
  it("keeps blank as null and 0 as 0", () => {
    expect(normalizeQuantity("")).toBeNull();
    expect(normalizeQuantity(undefined)).toBeNull();
    expect(normalizeQuantity("0")).toBe(0);
  });
});

describe("normalizePrice", () => {
  it("comma+2 digits = decimal, dot passes through", () => {
    expect(normalizePrice("3,25")).toBeCloseTo(3.25);
    expect(normalizePrice("1,20")).toBeCloseTo(1.2);
    expect(normalizePrice("3.25")).toBeCloseTo(3.25);
    expect(normalizePrice("4.10")).toBeCloseTo(4.1);
  });
  it("comma+3 digits = thousands separator", () => {
    expect(normalizePrice("1,200")).toBeCloseTo(1200);
  });
  it("blank = null", () => { expect(normalizePrice("")).toBeNull(); });
});

describe("normalizeCurrency", () => {
  it("uppercases", () => {
    expect(normalizeCurrency("usd")).toBe("USD");
    expect(normalizeCurrency("USD")).toBe("USD");
    expect(normalizeCurrency("")).toBeNull();
  });
});

describe("normalizeDate", () => {
  it("parses the format zoo to ISO", () => {
    expect(normalizeDate("2025-05-08").iso).toBe("2025-05-08");
    expect(normalizeDate("2025/04/23").iso).toBe("2025-04-23");
    expect(normalizeDate("2025.10.22").iso).toBe("2025-10-22");
    expect(normalizeDate("23-Jun-25").iso).toBe("2025-06-23");
    expect(normalizeDate("18/05/2025").iso).toBe("2025-05-18"); // D/M (18 > 12)
    expect(normalizeDate("1/22/2025").iso).toBe("2025-01-22");  // M/D (22 > 12)
  });
  it("flags ambiguous slash dates", () => {
    const d = normalizeDate("4/12/2025");
    expect(d.ambiguous).toBe(true);
    expect(d.iso).not.toBeNull();
  });
  it("blank = null, junk = invalid", () => {
    expect(normalizeDate("").iso).toBeNull();
    expect(normalizeDate("not a date").invalid).toBe(true);
  });
});

describe("normalizeText", () => {
  it("lowercases, collapses ws, strips Vietnamese diacritics", () => {
    expect(normalizeText("  Dệt   May  Hà Nội ")).toBe("det may ha noi");
    expect(normalizeText("Mét")).toBe("met");
  });
});

describe("normalizeStatus", () => {
  it("title-cases to canonical", () => {
    expect(normalizeStatus("CONFIRMED")).toBe("Confirmed");
    expect(normalizeStatus("in progress")).toBe("In Progress");
  });
});

describe("normalizeLine", () => {
  it("normalizes L#/Line #/line# to L#", () => {
    expect(normalizeLine("L2")).toBe("L2");
    expect(normalizeLine("line2")).toBe("L2");
    expect(normalizeLine("Line 1")).toBe("L1");
  });
});

describe("normalizeUom", () => {
  it("maps Mét/meter/m to m", () => {
    expect(normalizeUom("Mét")).toBe("m");
    expect(normalizeUom("meter")).toBe("m");
    expect(normalizeUom("kg")).toBe("kg");
  });
});
