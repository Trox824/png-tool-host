import { describe, it, expect } from "vitest";
import { matchProvince } from "../match";
import type { CommuneFile, WageZones } from "../types";

const wage: WageZones = {
  rates: { I: 5310000, II: 4730000, III: 4140000, IV: 3700000 },
  residualRule: "lowest present",
  provinces: {
    "ha noi": { I: ["Ba Đình"], IV: ["Sóc Sơn"] },
    "ca mau": { III: ["Ba Đình"] }, // same commune NAME, different province
  },
};

const haNoi: CommuneFile = {
  provinceId: "01",
  provinceName: "Hà Nội",
  wards: [
    { id: "c1", name: "Phường Ba Đình", type: "Phường", area: 1, population: 10, density: 10, center: [0, 0], polygons: [] },
    { id: "c2", name: "Xã Mỹ Đình", type: "Xã", area: 1, population: 5, density: 5, center: [0, 0], polygons: [] },
  ],
};

describe("matchProvince", () => {
  const res = matchProvince(haNoi, wage);
  it("matches a commune to the zone listed in ITS province (not another province)", () => {
    const m = res.find((r) => r.communeId === "c1")!;
    expect(m.zone).toBe("I"); // Hà Nội lists Ba Đình under I; Cà Mau's III is ignored
    expect(m.matchMethod).toBe("exact");
    expect(m.wageMonthly).toBe(5310000);
  });
  it("falls back to the province's lowest-wage present zone when unlisted", () => {
    const m = res.find((r) => r.communeId === "c2")!;
    expect(m.zone).toBe("IV"); // lowest present in Hà Nội is IV
    expect(m.matchMethod).toBe("residual");
    expect(m.wageMonthly).toBe(3700000);
  });
});

// ---------------------------------------------------------------------------
// BUG 1: diacritic-collision tests
// Two communes in the same province whose names strip to the same ASCII key
// but differ in diacritics and belong to different zones.
// ---------------------------------------------------------------------------
describe("diacritic-collision: same stripped key, different diacritics, different zones", () => {
  // "Đông Tiến" → stripped "dong tien" → Zone II
  // "Đồng Tiến" → stripped "dong tien" → Zone III
  // Under the old index both would get Zone II (first-wins collision).
  // The new code must resolve each to its own zone.
  const wageCollision: WageZones = {
    rates: { I: 5310000, II: 4730000, III: 4140000, IV: 3700000 },
    residualRule: "lowest present",
    provinces: {
      "thanh hoa": {
        II: ["Đông Tiến"],
        III: ["Đồng Tiến"],
      },
    },
  };

  const fileCollision: CommuneFile = {
    provinceId: "99",
    provinceName: "Thanh Hóa",
    wards: [
      { id: "w1", name: "Xã Đông Tiến", type: "Xã", area: 1, population: 1, density: 1, center: [0, 0], polygons: [] },
      { id: "w2", name: "Xã Đồng Tiến", type: "Xã", area: 1, population: 1, density: 1, center: [0, 0], polygons: [] },
    ],
  };

  const res = matchProvince(fileCollision, wageCollision);

  it("Đông Tiến resolves to Zone II (its own decree zone)", () => {
    const m = res.find((r) => r.communeId === "w1")!;
    expect(m.zone).toBe("II");
    expect(m.matchMethod).toBe("exact");
  });

  it("Đồng Tiến resolves to Zone III (its own decree zone, not shadowed by Đông Tiến)", () => {
    const m = res.find((r) => r.communeId === "w2")!;
    expect(m.zone).toBe("III");
    expect(m.matchMethod).toBe("exact");
  });
});

describe("diacritic-collision: Thạnh An vs Thanh An (TP. HCM)", () => {
  // "Thanh An" → Zone I, "Thạnh An" → Zone II
  // Both strip to "thanh an". Old code gave Zone I to both.
  // Province name "Hồ Chí Minh" normalizes to key "ho chi minh" (no prefix stripped).
  const wageHCM: WageZones = {
    rates: { I: 5310000, II: 4730000, III: 4140000, IV: 3700000 },
    residualRule: "lowest present",
    provinces: {
      "ho chi minh": {
        I: ["Thanh An"],
        II: ["Thạnh An"],
      },
    },
  };

  const fileHCM: CommuneFile = {
    provinceId: "79",
    provinceName: "Hồ Chí Minh",
    wards: [
      { id: "a1", name: "Thanh An",  type: "Xã", area: 1, population: 1, density: 1, center: [0, 0], polygons: [] },
      { id: "a2", name: "Thạnh An",  type: "Xã", area: 1, population: 1, density: 1, center: [0, 0], polygons: [] },
    ],
  };

  const res = matchProvince(fileHCM, wageHCM);

  it("Thanh An resolves to Zone I", () => {
    const m = res.find((r) => r.communeId === "a1")!;
    expect(m.zone).toBe("I");
    expect(m.matchMethod).toBe("exact");
  });

  it("Thạnh An resolves to Zone II (not shadowed by Thanh An)", () => {
    const m = res.find((r) => r.communeId === "a2")!;
    expect(m.zone).toBe("II");
    expect(m.matchMethod).toBe("exact");
  });
});

describe("diacritic-collision: Mỹ Thọ absent from decree → residual, not fuzzy/collision", () => {
  // Reality: Đồng Tháp has BOTH a "Mỹ Tho" ward and a "Mỹ Thọ" ward.
  // Decree lists "Mỹ Tho" = Zone II. The real "Mỹ Tho" ward consumes that
  // entry; "Mỹ Thọ" is a genuinely different commune (not in the decree) and
  // must resolve to residual (lowest present zone = III here), NOT inherit
  // Zone II via a stripped-key collision or fuzzy match.
  const wageDT: WageZones = {
    rates: { I: 5310000, II: 4730000, III: 4140000, IV: 3700000 },
    residualRule: "lowest present",
    provinces: {
      "dong thap": {
        II: ["Mỹ Tho"],
        III: ["Cao Lãnh"],
      },
    },
  };

  const fileDT: CommuneFile = {
    provinceId: "87",
    provinceName: "Đồng Tháp",
    wards: [
      { id: "dt0", name: "Mỹ Tho", type: "Xã", area: 1, population: 1, density: 1, center: [0, 0], polygons: [] },
      { id: "dt1", name: "Mỹ Thọ", type: "Xã", area: 1, population: 1, density: 1, center: [0, 0], polygons: [] },
    ],
  };

  const res = matchProvince(fileDT, wageDT);

  it("Mỹ Tho (the real commune) keeps Zone II via exact match", () => {
    const m = res.find((r) => r.communeId === "dt0")!;
    expect(m.zone).toBe("II");
    expect(m.matchMethod).toBe("exact");
  });

  it("Mỹ Thọ (absent from decree, twin already consumed) resolves to residual Zone III", () => {
    const m = res.find((r) => r.communeId === "dt1")!;
    expect(m.zone).toBe("III"); // residual = lowest present in Đồng Tháp
    expect(m.matchMethod).toBe("residual");
  });
});

describe("OCR tone-drop tolerance: decree 'Tự Lan' (typo) matches ward 'Tự Lạn'", () => {
  // The decree text dropped the nặng tone: it lists "Tự Lan" = Zone II, but the
  // only real ward is "Tự Lạn". Since no ward exactly matches "Tự Lan", the
  // unconsumed decree entry is available to the stripped fallback, so "Tự Lạn"
  // correctly inherits Zone II (it would be wrong to drop it to residual).
  const wageBN: WageZones = {
    rates: { I: 5310000, II: 4730000, III: 4140000, IV: 3700000 },
    residualRule: "lowest present",
    provinces: {
      "bac ninh": {
        II: ["Tự Lan"],
        III: ["Việt Yên"],
      },
    },
  };

  const fileBN: CommuneFile = {
    provinceId: "27",
    provinceName: "Bắc Ninh",
    wards: [
      { id: "bn1", name: "Tự Lạn", type: "Xã", area: 1, population: 1, density: 1, center: [0, 0], polygons: [] },
    ],
  };

  const res = matchProvince(fileBN, wageBN);

  it("Tự Lạn inherits Zone II from the unconsumed decree entry 'Tự Lan'", () => {
    const m = res.find((r) => r.communeId === "bn1")!;
    expect(m.zone).toBe("II");
    expect(m.matchMethod).toBe("exact");
  });
});

// ---------------------------------------------------------------------------
// BUG 2: no fuzzy tier — phonetically-similar-but-wrong names → residual
// ---------------------------------------------------------------------------
describe("no fuzzy matching: similar name resolves to residual, not the similar decree entry", () => {
  // "Hoành Mô" is only ~0.86 similar to "Hoành Bồ" (a decree entry for Zone I).
  // Old code would return Zone I via fuzzy. New code must return residual.
  const wageQN: WageZones = {
    rates: { I: 5310000, II: 4730000, III: 4140000, IV: 3700000 },
    residualRule: "lowest present",
    provinces: {
      "quang ninh": {
        I: ["Hoành Bồ"],
        III: ["Tiên Yên"],
      },
    },
  };

  const fileQN: CommuneFile = {
    provinceId: "22",
    provinceName: "Quảng Ninh",
    wards: [
      { id: "qn1", name: "Hoành Mô", type: "Xã", area: 1, population: 1, density: 1, center: [0, 0], polygons: [] },
    ],
  };

  const res = matchProvince(fileQN, wageQN);

  it("Hoành Mô does NOT get Zone I via phonetic match with Hoành Bồ; resolves to residual III", () => {
    const m = res.find((r) => r.communeId === "qn1")!;
    expect(m.zone).toBe("III"); // residual = lowest present in Quảng Ninh
    expect(m.matchMethod).toBe("residual");
  });
});
