# Geo Wage Map (Tool #2) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

> **DEPENDS ON PLAN A (host shell + tool #1).** This plan assumes Plan A has already produced: a Next.js App-Router app at the repo root, `pnpm` workspace, Tailwind v4 + shadcn/ui (new-york) with `globals.css` Linear tokens, the shared `DataTable` and `PageHeader`/`StatusBadge` components under `src/components/`, tRPC wired (`src/server/api/`), `vitest` configured (`pnpm vitest run`), and `src/server/tool-registry.ts` exporting a `tools` array whose entries are `{ id, name, icon, route, status }` with `status: "live" | "coming-soon"` and a `geo-map` entry currently `status: "coming-soon"`. Do **not** re-scaffold any of that. This plan only adds the geo-map tool's engine, build pipeline, and UI, and flips the registry entry to `live`.

**Goal:** Add an interactive Vietnam commune wage map (tool #2) that colors all ~3,300 communes by their 2026 minimum-wage zone and shows population, built from the official decree PDFs + commune-boundary JSON.

**Architecture:** A pure-TS engine (PDF-text parse → province-scoped name match → enrich → simplify) runs at build time via `tsx` scripts and emits one static GeoJSON `FeatureCollection` plus a match report into `public/geo/`. A React-Leaflet client component (dynamically imported, `ssr:false`) loads that static file and renders the choropleth + a toggleable population layer + hover tooltips. No server compute at runtime, no DB, no auth.

**Tech Stack:** TypeScript, Next.js App Router, React-Leaflet + Leaflet, `@turf/simplify` for geometry, `unpdf` for in-TS PDF text extraction (with a `pdftotext`/OCR fallback shim), Zod, vitest, pnpm, tsx.

## Global Constraints

- Package manager: **pnpm** (use `pnpm add`, `pnpm vitest run`, `pnpm exec tsx`).
- Engine modules under `src/server/tools/geo-map/` are **pure** (no file/network I/O); all I/O lives in `scripts/geo-map/*`. Engine is unit-tested with **vitest**.
- Rendering library is **React-Leaflet** (with a pre-simplified GeoJSON source).
- Geometry is **simplified at build time** (`@turf/simplify`) and emitted as **ONE** `FeatureCollection` to `public/geo/communes.geojson`.
- Wage extraction is **pre-run once** and committed to `data/geo/wage_zones.json` (deterministic, demo-safe).
- PDF text via **`unpdf`/`pdftotext` primary**; OCR (`pdftoppm` → tesseract `vie` or a vision-LLM) is a **fallback only** for pages that return no text.
- Name matching is **province-scoped — NEVER global** (commune names repeat across provinces).
- Residual default zone = **the lowest-wage zone present in that province** (zone `IV` is lowest wage; "lowest present" = highest Roman numeral that appears for the province). State this assumption in the match report.
- No DB, no auth. Railway serves the static assets via the Next app.
- Body zone → monthly VND rates (verified): **I 5_310_000, II 4_730_000, III 4_140_000, IV 3_700_000**.
- Data source dir (note the **trailing space** in `png-test `): `"/Users/tuanhungnguyen/Desktop/png-test /png_geomap_test/data/"` — communes at `data/communes/{provinceId}.json`, decree PDFs `ND293-2025-NDCP_annex.pdf` / `ND293-2025-NDCP_body.pdf`, `provinces.json`.

---

### Task 1: Dependencies and directories

**Files:**
- Modify: `package.json` (deps)
- Create: `src/server/tools/geo-map/.gitkeep`, `scripts/geo-map/.gitkeep`, `data/geo/.gitkeep`, `public/geo/.gitkeep`

**Interfaces:**
- Consumes: nothing
- Produces: installed packages `react-leaflet`, `leaflet`, `@types/leaflet`, `@turf/simplify`, `@turf/helpers`, `unpdf`, dev `tsx`; the four directories above.

- [ ] **Step 1: Install runtime deps**

Run:
```bash
cd "/Users/tuanhungnguyen/Desktop/png-test /png-tool-host"
pnpm add react-leaflet leaflet @turf/simplify @turf/helpers unpdf
pnpm add -D @types/leaflet tsx
```
Expected: pnpm reports the packages added; no peer-dep errors that block install.

- [ ] **Step 2: Create the directory skeleton**

Run:
```bash
cd "/Users/tuanhungnguyen/Desktop/png-test /png-tool-host"
mkdir -p src/server/tools/geo-map/__tests__ scripts/geo-map data/geo public/geo
touch src/server/tools/geo-map/.gitkeep scripts/geo-map/.gitkeep data/geo/.gitkeep public/geo/.gitkeep
```
Expected: directories exist (`ls src/server/tools/geo-map` shows `.gitkeep` and `__tests__`).

- [ ] **Step 3: Commit**

```bash
git add package.json pnpm-lock.yaml src/server/tools/geo-map data/geo public/geo scripts/geo-map
git commit -m "chore(geo-map): add deps and directory skeleton"
```

---

### Task 2: Engine types

**Files:**
- Create: `src/server/tools/geo-map/types.ts`
- Test: `src/server/tools/geo-map/__tests__/types.test.ts`

**Interfaces:**
- Consumes: nothing
- Produces:
  - `type Zone = "I" | "II" | "III" | "IV"`; `const ZONES: readonly Zone[]`
  - `interface ZoneRates { I:number; II:number; III:number; IV:number }`
  - `interface WageZones { rates: ZoneRates; residualRule: string; provinces: Record<string, Partial<Record<Zone, string[]>>> }`
  - `type MatchMethod = "exact" | "fuzzy" | "residual" | "unmatched"`
  - `interface CommuneMatch { provinceId:string; communeId:string; zone:Zone|null; wageMonthly:number|null; matchMethod:MatchMethod; confidence:number }`
  - `interface CommuneFeatureProps { communeId:string; name:string; province:string; provinceId:string; zone:Zone|null; wageMonthly:number|null; population:number; density:number; area:number; matchMethod:MatchMethod }`
  - `interface CommuneRaw { id:string; name:string; type:string; area:number; population:number; density:number; center:[number,number]; polygons:number[][][][] }`
  - `interface CommuneFile { provinceId:string; provinceName:string; wards:CommuneRaw[] }`
  - `const WageZonesSchema: z.ZodType<WageZones>`
  - `function residualZone(present: Zone[]): Zone | null` — returns the lowest-wage zone present (last of `ZONES` order that appears), or `null` if none present.

- [ ] **Step 1: Write the failing test**

```ts
// src/server/tools/geo-map/__tests__/types.test.ts
import { describe, it, expect } from "vitest";
import { ZONES, residualZone, WageZonesSchema } from "../types";

describe("geo-map types", () => {
  it("ZONES is ordered highest-wage to lowest", () => {
    expect(ZONES).toEqual(["I", "II", "III", "IV"]);
  });

  it("residualZone returns the lowest-wage zone present", () => {
    expect(residualZone(["I", "III"])).toBe("III");
    expect(residualZone(["II"])).toBe("II");
    expect(residualZone([])).toBeNull();
  });

  it("WageZonesSchema accepts a valid object", () => {
    const ok = WageZonesSchema.safeParse({
      rates: { I: 5310000, II: 4730000, III: 4140000, IV: 3700000 },
      residualRule: "x",
      provinces: { "ha noi": { I: ["hoan kiem"] } },
    });
    expect(ok.success).toBe(true);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm vitest run src/server/tools/geo-map/__tests__/types.test.ts`
Expected: FAIL — `Cannot find module '../types'`.

- [ ] **Step 3: Write minimal implementation**

```ts
// src/server/tools/geo-map/types.ts
import { z } from "zod";

export type Zone = "I" | "II" | "III" | "IV";
export const ZONES: readonly Zone[] = ["I", "II", "III", "IV"] as const;

export interface ZoneRates { I: number; II: number; III: number; IV: number }

export interface WageZones {
  rates: ZoneRates;
  residualRule: string;
  /** key = normalized province name -> zone -> commune display names */
  provinces: Record<string, Partial<Record<Zone, string[]>>>;
}

export type MatchMethod = "exact" | "fuzzy" | "residual" | "unmatched";

export interface CommuneMatch {
  provinceId: string;
  communeId: string;
  zone: Zone | null;
  wageMonthly: number | null;
  matchMethod: MatchMethod;
  confidence: number;
}

export interface CommuneFeatureProps {
  communeId: string;
  name: string;
  province: string;
  provinceId: string;
  zone: Zone | null;
  wageMonthly: number | null;
  population: number;
  density: number;
  area: number;
  matchMethod: MatchMethod;
}

export interface CommuneRaw {
  id: string;
  name: string;
  type: string;
  area: number;
  population: number;
  density: number;
  center: [number, number];
  polygons: number[][][][];
}

export interface CommuneFile {
  provinceId: string;
  provinceName: string;
  wards: CommuneRaw[];
}

const zoneArray = z.array(z.string());
export const WageZonesSchema: z.ZodType<WageZones> = z.object({
  rates: z.object({ I: z.number(), II: z.number(), III: z.number(), IV: z.number() }),
  residualRule: z.string(),
  provinces: z.record(
    z.string(),
    z.object({ I: zoneArray, II: zoneArray, III: zoneArray, IV: zoneArray }).partial(),
  ),
});

export function residualZone(present: Zone[]): Zone | null {
  for (let i = ZONES.length - 1; i >= 0; i--) {
    if (present.includes(ZONES[i])) return ZONES[i];
  }
  return null;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm vitest run src/server/tools/geo-map/__tests__/types.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add src/server/tools/geo-map/types.ts src/server/tools/geo-map/__tests__/types.test.ts
git commit -m "feat(geo-map): engine types and residualZone helper"
```

---

### Task 3: Vietnamese name normalization

**Files:**
- Create: `src/server/tools/geo-map/normalize-name.ts`
- Test: `src/server/tools/geo-map/__tests__/normalize-name.test.ts`

**Interfaces:**
- Consumes: nothing
- Produces:
  - `function normalizeName(input: string): string` — lower-cased, diacritics removed (`đ→d`), leading admin prefix removed (`phường|xã|thị trấn|thị xã|thành phố|tỉnh|tp|quận|huyện`), punctuation removed, whitespace collapsed.

- [ ] **Step 1: Write the failing test**

```ts
// src/server/tools/geo-map/__tests__/normalize-name.test.ts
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm vitest run src/server/tools/geo-map/__tests__/normalize-name.test.ts`
Expected: FAIL — `Cannot find module '../normalize-name'`.

- [ ] **Step 3: Write minimal implementation**

```ts
// src/server/tools/geo-map/normalize-name.ts
const PREFIXES = [
  "thanh pho truc thuoc trung uong",
  "thanh pho",
  "thi tran",
  "thi xa",
  "tinh",
  "tp",
  "quan",
  "huyen",
  "phuong",
  "xa",
];

export function normalizeName(input: string): string {
  let s = (input ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "") // strip combining diacritics
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ") // punctuation -> space
    .replace(/\s+/g, " ")
    .trim();

  for (const p of PREFIXES) {
    if (s === p) break;
    if (s.startsWith(p + " ")) {
      s = s.slice(p.length + 1);
      break;
    }
  }
  return s.replace(/\s+/g, " ").trim();
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm vitest run src/server/tools/geo-map/__tests__/normalize-name.test.ts`
Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
git add src/server/tools/geo-map/normalize-name.ts src/server/tools/geo-map/__tests__/normalize-name.test.ts
git commit -m "feat(geo-map): Vietnamese name normalization"
```

---

### Task 4: Wage extraction from decree text (pure)

**Files:**
- Create: `src/server/tools/geo-map/extract-wage.ts`
- Test: `src/server/tools/geo-map/__tests__/extract-wage.test.ts`

**Interfaces:**
- Consumes: `Zone`, `ZoneRates`, `WageZones` from `./types`; `normalizeName` from `./normalize-name`.
- Produces:
  - `function parseBodyRates(bodyText: string): ZoneRates`
  - `function parseAnnex(annexText: string): Record<string, Partial<Record<Zone, string[]>>>` — keyed by normalized province name; commune name lists per zone (display form, trimmed).
  - `function extractWageZones(annexText: string, bodyText: string, residualRule?: string): WageZones`

- [ ] **Step 1: Write the failing test**

```ts
// src/server/tools/geo-map/__tests__/extract-wage.test.ts
import { describe, it, expect } from "vitest";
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
});

describe("extractWageZones", () => {
  it("combines rates + provinces", () => {
    const wz = extractWageZones(ANNEX, BODY, "Residual = lowest zone present.");
    expect(wz.rates.I).toBe(5310000);
    expect(wz.provinces["ha noi"].I?.[0]).toBe("Hoàn Kiếm");
    expect(wz.residualRule).toContain("Residual");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm vitest run src/server/tools/geo-map/__tests__/extract-wage.test.ts`
Expected: FAIL — `Cannot find module '../extract-wage'`.

- [ ] **Step 3: Write minimal implementation**

```ts
// src/server/tools/geo-map/extract-wage.ts
import type { Zone, ZoneRates, WageZones } from "./types";
import { ZONES } from "./types";
import { normalizeName } from "./normalize-name";

const ZONE_WORDS: Record<string, Zone> = { I: "I", II: "II", III: "III", IV: "IV" };

export function parseBodyRates(bodyText: string): ZoneRates {
  const rates: Partial<ZoneRates> = {};
  // Match "Vùng <zone>" then the next "d.ddd.ddd" number that follows.
  const re = /Vùng\s+(IV|III|II|I)\b([\s\S]*?)(\d{1,2}(?:\.\d{3})+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(bodyText)) !== null) {
    const zone = ZONE_WORDS[m[1]];
    const value = Number(m[3].replace(/\./g, ""));
    if (zone && rates[zone] === undefined) rates[zone] = value;
  }
  return { I: rates.I ?? 0, II: rates.II ?? 0, III: rates.III ?? 0, IV: rates.IV ?? 0 };
}

const PROVINCE_RE = /^\s*\d{1,2}\.\s+(?:Thành phố|Tỉnh)\s+(.+?)\s*$/;
const ZONE_RE = /Vùng\s+(IV|III|II|I)\s*,\s*gồm\s+các\s+(?:phường|xã|thị trấn)?\s*([\s\S]*)/;

export function parseAnnex(annexText: string): Record<string, Partial<Record<Zone, string[]>>> {
  const lines = annexText.split(/\r?\n/);
  const out: Record<string, Partial<Record<Zone, string[]>>> = {};
  let provinceKey: string | null = null;
  let zone: Zone | null = null;
  let buffer: string[] = [];

  const flush = () => {
    if (provinceKey && zone && buffer.length) {
      const names = buffer
        .join(" ")
        .split(/[,;]/)
        .map((n) => n.replace(/\s+/g, " ").trim())
        .filter((n) => n.length > 0 && !/^và$/i.test(n));
      if (!out[provinceKey]) out[provinceKey] = {};
      out[provinceKey][zone] = (out[provinceKey][zone] ?? []).concat(names);
    }
    buffer = [];
  };

  for (const raw of lines) {
    const line = raw.replace(/^[-•\s]+/, "").trimEnd();
    const prov = raw.match(PROVINCE_RE);
    if (prov) {
      flush();
      zone = null;
      provinceKey = normalizeName(prov[1]);
      continue;
    }
    const zoneMatch = line.match(ZONE_RE);
    if (zoneMatch) {
      flush();
      zone = ZONE_WORDS[zoneMatch[1]];
      buffer.push(zoneMatch[2]);
      continue;
    }
    if (zone) buffer.push(line); // continuation (wrapped) line
  }
  flush();
  return out;
}

export function extractWageZones(
  annexText: string,
  bodyText: string,
  residualRule = "Communes not listed fall back to the lowest-wage zone present in their province.",
): WageZones {
  return {
    rates: parseBodyRates(bodyText),
    residualRule,
    provinces: parseAnnex(annexText),
  };
}

export { ZONES };
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm vitest run src/server/tools/geo-map/__tests__/extract-wage.test.ts`
Expected: PASS (5 tests). If the wrapped-list assertion fails, confirm continuation lines are appended only while `zone` is set.

- [ ] **Step 5: Commit**

```bash
git add src/server/tools/geo-map/extract-wage.ts src/server/tools/geo-map/__tests__/extract-wage.test.ts
git commit -m "feat(geo-map): parse decree annex prose + body wage rates"
```

---

### Task 5: PDF text extraction script (I/O + OCR fallback)

**Files:**
- Create: `scripts/geo-map/extract-pdf-text.ts`
- Test: `scripts/geo-map/__tests__/extract-pdf-text.test.ts`

**Interfaces:**
- Consumes: `unpdf`; the real decree PDFs.
- Produces:
  - `async function extractPdfText(pdfPath: string): Promise<string>` — returns the text layer via `unpdf`; if the result is shorter than `MIN_TEXT_CHARS` (200), throws an error pointing to the OCR fallback (`ocrPdf`), which is a documented shim.
  - `async function ocrPdf(pdfPath: string): Promise<string>` — fallback shim: throws `"OCR fallback not configured: install tesseract `vie` or wire a vision model"` (only invoked when the text layer is empty; the verified data has a full text layer so this is never hit).
  - `const DATA_DIR: string`, `const ANNEX_PDF: string`, `const BODY_PDF: string` — absolute paths to the source files.

- [ ] **Step 1: Write the failing test**

```ts
// scripts/geo-map/__tests__/extract-pdf-text.test.ts
import { describe, it, expect } from "vitest";
import { extractPdfText, ANNEX_PDF, BODY_PDF } from "../extract-pdf-text";

describe("extractPdfText (integration against real decree PDFs)", () => {
  it("extracts the annex text layer with Vietnamese diacritics", async () => {
    const text = await extractPdfText(ANNEX_PDF);
    expect(text.length).toBeGreaterThan(5000);
    expect(text).toContain("Thành phố Hà Nội");
    expect(text).toContain("Vùng I");
  }, 30000);

  it("extracts the body text layer with the rate numbers", async () => {
    const text = await extractPdfText(BODY_PDF);
    expect(text).toContain("5.310.000");
  }, 30000);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm vitest run scripts/geo-map/__tests__/extract-pdf-text.test.ts`
Expected: FAIL — `Cannot find module '../extract-pdf-text'`.

- [ ] **Step 3: Write minimal implementation**

```ts
// scripts/geo-map/extract-pdf-text.ts
import { readFile } from "node:fs/promises";
import { extractText, getDocumentProxy } from "unpdf";

export const DATA_DIR = "/Users/tuanhungnguyen/Desktop/png-test /png_geomap_test/data";
export const ANNEX_PDF = `${DATA_DIR}/ND293-2025-NDCP_annex.pdf`;
export const BODY_PDF = `${DATA_DIR}/ND293-2025-NDCP_body.pdf`;

const MIN_TEXT_CHARS = 200;

export async function ocrPdf(_pdfPath: string): Promise<string> {
  throw new Error(
    "OCR fallback not configured: install tesseract `vie` (pdftoppm -> tesseract) or wire a vision model. " +
      "Verified data has a full text layer, so this path should not be reached.",
  );
}

export async function extractPdfText(pdfPath: string): Promise<string> {
  const buf = await readFile(pdfPath);
  const pdf = await getDocumentProxy(new Uint8Array(buf));
  const { text } = await extractText(pdf, { mergePages: true });
  const merged = Array.isArray(text) ? text.join("\n") : text;
  if (merged.replace(/\s/g, "").length < MIN_TEXT_CHARS) {
    return ocrPdf(pdfPath);
  }
  return merged;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm vitest run scripts/geo-map/__tests__/extract-pdf-text.test.ts`
Expected: PASS (2 tests). If `unpdf` returns per-page joined differently and an assertion misses, log `text.slice(0, 500)` to confirm the text layer, then adjust the join.

- [ ] **Step 5: Commit**

```bash
git add scripts/geo-map/extract-pdf-text.ts scripts/geo-map/__tests__/extract-pdf-text.test.ts
git commit -m "feat(geo-map): PDF text extraction via unpdf with OCR fallback shim"
```

---

### Task 6: Generate and commit `wage_zones.json`

**Files:**
- Create: `scripts/geo-map/extract-wage-zones.ts`
- Create (generated, committed): `data/geo/wage_zones.json`
- Test: `src/server/tools/geo-map/__tests__/wage-zones-fixture.test.ts`

**Interfaces:**
- Consumes: `extractPdfText`, `ANNEX_PDF`, `BODY_PDF` from `scripts/geo-map/extract-pdf-text`; `extractWageZones` from engine; `WageZonesSchema` from `./types`.
- Produces: a committed `data/geo/wage_zones.json` validated by `WageZonesSchema`, containing all 34 provinces and the four verified rates.

- [ ] **Step 1: Write the extraction script**

```ts
// scripts/geo-map/extract-wage-zones.ts
import { writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { extractPdfText, ANNEX_PDF, BODY_PDF } from "./extract-pdf-text";
import { extractWageZones } from "../../src/server/tools/geo-map/extract-wage";
import { WageZonesSchema } from "../../src/server/tools/geo-map/types";

async function main() {
  const [annex, body] = await Promise.all([extractPdfText(ANNEX_PDF), extractPdfText(BODY_PDF)]);
  const wz = WageZonesSchema.parse(extractWageZones(annex, body));
  const provinceCount = Object.keys(wz.provinces).length;
  if (provinceCount < 30) throw new Error(`Expected ~34 provinces, got ${provinceCount}`);
  const out = resolve(process.cwd(), "data/geo/wage_zones.json");
  await writeFile(out, JSON.stringify(wz, null, 2), "utf8");
  console.log(`Wrote ${out}: ${provinceCount} provinces, rates`, wz.rates);
}
main().catch((e) => { console.error(e); process.exit(1); });
```

- [ ] **Step 2: Run the script against real PDFs**

Run:
```bash
cd "/Users/tuanhungnguyen/Desktop/png-test /png-tool-host"
pnpm exec tsx scripts/geo-map/extract-wage-zones.ts
```
Expected: prints `Wrote .../data/geo/wage_zones.json: 34 provinces, rates { I: 5310000, II: 4730000, III: 4140000, IV: 3700000 }`. If province count is low, inspect `parseAnnex` against `extractPdfText(ANNEX_PDF)` output and fix the regex in Task 4 (re-run its tests), then re-run this.

- [ ] **Step 3: Write a fixture guard test**

```ts
// src/server/tools/geo-map/__tests__/wage-zones-fixture.test.ts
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
```

- [ ] **Step 4: Run the guard test**

Run: `pnpm vitest run src/server/tools/geo-map/__tests__/wage-zones-fixture.test.ts`
Expected: PASS (2 tests).

- [ ] **Step 5: Commit**

```bash
git add scripts/geo-map/extract-wage-zones.ts data/geo/wage_zones.json src/server/tools/geo-map/__tests__/wage-zones-fixture.test.ts
git commit -m "feat(geo-map): extract and commit wage_zones.json from decree PDFs"
```

---

### Task 7: Province-scoped matching (pure)

**Files:**
- Create: `src/server/tools/geo-map/match.ts`
- Test: `src/server/tools/geo-map/__tests__/match.test.ts`

**Interfaces:**
- Consumes: `Zone`, `WageZones`, `CommuneFile`, `CommuneMatch`, `MatchMethod` from `./types`; `ZONES`, `residualZone` from `./types`; `normalizeName` from `./normalize-name`.
- Produces:
  - `function matchProvince(file: CommuneFile, wage: WageZones): CommuneMatch[]` — province-scoped. For each ward: exact normalized hit in any zone for that province → `matchMethod:"exact"`, `confidence:1`; else fuzzy (best ratio ≥ `FUZZY_THRESHOLD` 0.86) → `"fuzzy"` with that confidence; else residual zone for the province → `"residual"`, `confidence:0.3`; if the province has no zones at all → `zone:null`, `"unmatched"`, `confidence:0`.
  - `function matchAll(files: CommuneFile[], wage: WageZones): CommuneMatch[]`
  - `const FUZZY_THRESHOLD = 0.86`

- [ ] **Step 1: Write the failing test**

```ts
// src/server/tools/geo-map/__tests__/match.test.ts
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm vitest run src/server/tools/geo-map/__tests__/match.test.ts`
Expected: FAIL — `Cannot find module '../match'`.

- [ ] **Step 3: Write minimal implementation**

```ts
// src/server/tools/geo-map/match.ts
import type { Zone, WageZones, CommuneFile, CommuneMatch } from "./types";
import { ZONES, residualZone } from "./types";
import { normalizeName } from "./normalize-name";

export const FUZZY_THRESHOLD = 0.86;

function levenshtein(a: string, b: string): number {
  const m = a.length, n = b.length;
  if (!m) return n; if (!n) return m;
  const d = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    let prev = d[0]; d[0] = i;
    for (let j = 1; j <= n; j++) {
      const tmp = d[j];
      d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return d[n];
}

function ratio(a: string, b: string): number {
  if (!a && !b) return 1;
  const dist = levenshtein(a, b);
  return 1 - dist / Math.max(a.length, b.length);
}

export function matchProvince(file: CommuneFile, wage: WageZones): CommuneMatch[] {
  const provinceKey = normalizeName(file.provinceName);
  const zoneLists = wage.provinces[provinceKey] ?? {};
  const present = ZONES.filter((z) => (zoneLists[z]?.length ?? 0) > 0);

  // Build normalized index: commune-name-key -> zone (first wins by zone order I..IV)
  const index = new Map<string, Zone>();
  for (const z of ZONES) {
    for (const raw of zoneLists[z] ?? []) {
      const k = normalizeName(raw);
      if (!index.has(k)) index.set(k, z);
    }
  }
  const fallback = residualZone(present);

  return file.wards.map((w): CommuneMatch => {
    const key = normalizeName(w.name);
    const exact = index.get(key);
    if (exact) {
      return { provinceId: file.provinceId, communeId: w.id, zone: exact, wageMonthly: wage.rates[exact], matchMethod: "exact", confidence: 1 };
    }
    // fuzzy within this province only
    let best: { zone: Zone; score: number } | null = null;
    for (const [k, z] of index) {
      const s = ratio(key, k);
      if (s >= FUZZY_THRESHOLD && (!best || s > best.score)) best = { zone: z, score: s };
    }
    if (best) {
      return { provinceId: file.provinceId, communeId: w.id, zone: best.zone, wageMonthly: wage.rates[best.zone], matchMethod: "fuzzy", confidence: best.score };
    }
    if (fallback) {
      return { provinceId: file.provinceId, communeId: w.id, zone: fallback, wageMonthly: wage.rates[fallback], matchMethod: "residual", confidence: 0.3 };
    }
    return { provinceId: file.provinceId, communeId: w.id, zone: null, wageMonthly: null, matchMethod: "unmatched", confidence: 0 };
  });
}

export function matchAll(files: CommuneFile[], wage: WageZones): CommuneMatch[] {
  return files.flatMap((f) => matchProvince(f, wage));
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm vitest run src/server/tools/geo-map/__tests__/match.test.ts`
Expected: PASS (2 tests).

- [ ] **Step 5: Commit**

```bash
git add src/server/tools/geo-map/match.ts src/server/tools/geo-map/__tests__/match.test.ts
git commit -m "feat(geo-map): province-scoped matching with residual fallback"
```

---

### Task 8: Enrichment to GeoJSON features (pure)

**Files:**
- Create: `src/server/tools/geo-map/enrich.ts`
- Test: `src/server/tools/geo-map/__tests__/enrich.test.ts`

**Interfaces:**
- Consumes: `CommuneFile`, `CommuneMatch`, `CommuneFeatureProps` from `./types`.
- Produces:
  - `type CommuneFeature = { type:"Feature"; properties:CommuneFeatureProps; geometry:{ type:"MultiPolygon"; coordinates:number[][][][] } }`
  - `function toFeature(ward, file, match): CommuneFeature`
  - `function enrichCommunes(files: CommuneFile[], matches: CommuneMatch[]): CommuneFeature[]` — joins by `communeId`.

- [ ] **Step 1: Write the failing test**

```ts
// src/server/tools/geo-map/__tests__/enrich.test.ts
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm vitest run src/server/tools/geo-map/__tests__/enrich.test.ts`
Expected: FAIL — `Cannot find module '../enrich'`.

- [ ] **Step 3: Write minimal implementation**

```ts
// src/server/tools/geo-map/enrich.ts
import type { CommuneFile, CommuneRaw, CommuneMatch, CommuneFeatureProps } from "./types";

export type CommuneFeature = {
  type: "Feature";
  properties: CommuneFeatureProps;
  geometry: { type: "MultiPolygon"; coordinates: number[][][][] };
};

export function toFeature(ward: CommuneRaw, file: CommuneFile, match: CommuneMatch): CommuneFeature {
  return {
    type: "Feature",
    properties: {
      communeId: ward.id,
      name: ward.name,
      province: file.provinceName,
      provinceId: file.provinceId,
      zone: match.zone,
      wageMonthly: match.wageMonthly,
      population: ward.population,
      density: ward.density,
      area: ward.area,
      matchMethod: match.matchMethod,
    },
    geometry: { type: "MultiPolygon", coordinates: ward.polygons },
  };
}

export function enrichCommunes(files: CommuneFile[], matches: CommuneMatch[]): CommuneFeature[] {
  const byId = new Map(matches.map((m) => [m.communeId, m]));
  const out: CommuneFeature[] = [];
  for (const file of files) {
    for (const ward of file.wards) {
      const m = byId.get(ward.id);
      if (m) out.push(toFeature(ward, file, m));
    }
  }
  return out;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm vitest run src/server/tools/geo-map/__tests__/enrich.test.ts`
Expected: PASS (1 test).

- [ ] **Step 5: Commit**

```bash
git add src/server/tools/geo-map/enrich.ts src/server/tools/geo-map/__tests__/enrich.test.ts
git commit -m "feat(geo-map): enrich communes into GeoJSON features"
```

---

### Task 9: Geometry simplification (pure wrapper)

**Files:**
- Create: `src/server/tools/geo-map/simplify.ts`
- Test: `src/server/tools/geo-map/__tests__/simplify.test.ts`

**Interfaces:**
- Consumes: `@turf/simplify`; `CommuneFeature` from `./enrich`.
- Produces:
  - `const DEFAULT_TOLERANCE = 0.001`
  - `function simplifyFeature(f: CommuneFeature, tolerance?: number): CommuneFeature` — returns a feature whose geometry has ≤ the vertex count of the input (never increases), preserving `properties`.

- [ ] **Step 1: Write the failing test**

```ts
// src/server/tools/geo-map/__tests__/simplify.test.ts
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm vitest run src/server/tools/geo-map/__tests__/simplify.test.ts`
Expected: FAIL — `Cannot find module '../simplify'`.

- [ ] **Step 3: Write minimal implementation**

```ts
// src/server/tools/geo-map/simplify.ts
import simplify from "@turf/simplify";
import type { CommuneFeature } from "./enrich";

export const DEFAULT_TOLERANCE = 0.001;

export function simplifyFeature(f: CommuneFeature, tolerance = DEFAULT_TOLERANCE): CommuneFeature {
  // turf mutates a deep clone; keep our exact property shape.
  const simplified = simplify(
    { type: "Feature", properties: {}, geometry: f.geometry } as never,
    { tolerance, highQuality: false, mutate: false },
  ) as { geometry: CommuneFeature["geometry"] };
  return { type: "Feature", properties: f.properties, geometry: simplified.geometry };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm vitest run src/server/tools/geo-map/__tests__/simplify.test.ts`
Expected: PASS (1 test). If `@turf/simplify`'s default export interop fails under vitest, change the import to `import { simplify } from "@turf/turf"` only if already present; otherwise `import simplifyDefault from "@turf/simplify"` and call `(simplifyDefault as any)`.

- [ ] **Step 5: Commit**

```bash
git add src/server/tools/geo-map/simplify.ts src/server/tools/geo-map/__tests__/simplify.test.ts
git commit -m "feat(geo-map): build-time geometry simplification wrapper"
```

---

### Task 10: Match report builder (pure)

**Files:**
- Create: `src/server/tools/geo-map/report.ts`
- Test: `src/server/tools/geo-map/__tests__/report.test.ts`

**Interfaces:**
- Consumes: `CommuneMatch`, `CommuneFile` from `./types`.
- Produces:
  - `interface MatchReport { total:number; byMethod:Record<string,number>; residual:number; unmatched:number; perProvince:Array<{ provinceId:string; province:string; total:number; matched:number; residual:number; rate:number }>; rules:string[] }`
  - `function buildMatchReport(files: CommuneFile[], matches: CommuneMatch[], rules: string[]): MatchReport`

- [ ] **Step 1: Write the failing test**

```ts
// src/server/tools/geo-map/__tests__/report.test.ts
import { describe, it, expect } from "vitest";
import { buildMatchReport } from "../report";
import type { CommuneFile, CommuneMatch } from "../types";

const files: CommuneFile[] = [{
  provinceId: "01", provinceName: "Hà Nội",
  wards: [
    { id: "a", name: "A", type: "Xã", area: 1, population: 1, density: 1, center: [0, 0], polygons: [] },
    { id: "b", name: "B", type: "Xã", area: 1, population: 1, density: 1, center: [0, 0], polygons: [] },
  ],
}];
const matches: CommuneMatch[] = [
  { provinceId: "01", communeId: "a", zone: "I", wageMonthly: 5310000, matchMethod: "exact", confidence: 1 },
  { provinceId: "01", communeId: "b", zone: "IV", wageMonthly: 3700000, matchMethod: "residual", confidence: 0.3 },
];

describe("buildMatchReport", () => {
  const r = buildMatchReport(files, matches, ["rule one"]);
  it("counts totals, methods, residual, and per-province rate", () => {
    expect(r.total).toBe(2);
    expect(r.byMethod.exact).toBe(1);
    expect(r.residual).toBe(1);
    expect(r.unmatched).toBe(0);
    expect(r.perProvince[0]).toMatchObject({ provinceId: "01", total: 2, matched: 1, residual: 1, rate: 0.5 });
    expect(r.rules).toContain("rule one");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm vitest run src/server/tools/geo-map/__tests__/report.test.ts`
Expected: FAIL — `Cannot find module '../report'`.

- [ ] **Step 3: Write minimal implementation**

```ts
// src/server/tools/geo-map/report.ts
import type { CommuneMatch, CommuneFile } from "./types";

export interface MatchReport {
  total: number;
  byMethod: Record<string, number>;
  residual: number;
  unmatched: number;
  perProvince: Array<{ provinceId: string; province: string; total: number; matched: number; residual: number; rate: number }>;
  rules: string[];
}

export function buildMatchReport(files: CommuneFile[], matches: CommuneMatch[], rules: string[]): MatchReport {
  const byMethod: Record<string, number> = {};
  for (const m of matches) byMethod[m.matchMethod] = (byMethod[m.matchMethod] ?? 0) + 1;

  const provinceName = new Map(files.map((f) => [f.provinceId, f.provinceName]));
  const grouped = new Map<string, CommuneMatch[]>();
  for (const m of matches) {
    const arr = grouped.get(m.provinceId) ?? [];
    arr.push(m);
    grouped.set(m.provinceId, arr);
  }

  const perProvince = [...grouped.entries()].map(([provinceId, ms]) => {
    const total = ms.length;
    const matched = ms.filter((m) => m.matchMethod === "exact" || m.matchMethod === "fuzzy").length;
    const residual = ms.filter((m) => m.matchMethod === "residual").length;
    return { provinceId, province: provinceName.get(provinceId) ?? provinceId, total, matched, residual, rate: total ? matched / total : 0 };
  }).sort((a, b) => a.provinceId.localeCompare(b.provinceId));

  return {
    total: matches.length,
    byMethod,
    residual: byMethod.residual ?? 0,
    unmatched: byMethod.unmatched ?? 0,
    perProvince,
    rules,
  };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm vitest run src/server/tools/geo-map/__tests__/report.test.ts`
Expected: PASS (1 test).

- [ ] **Step 5: Commit**

```bash
git add src/server/tools/geo-map/report.ts src/server/tools/geo-map/__tests__/report.test.ts
git commit -m "feat(geo-map): match report builder"
```

---

### Task 11: Build orchestrator — emit static GeoJSON + report

**Files:**
- Create: `scripts/geo-map/load-communes.ts`
- Create: `scripts/geo-map/build.ts`
- Test: `scripts/geo-map/__tests__/build-output.test.ts`

**Interfaces:**
- Consumes: `matchAll` (`./match`), `enrichCommunes` (`./enrich`), `simplifyFeature` + `DEFAULT_TOLERANCE` (`./simplify`), `buildMatchReport` (`./report`), `WageZonesSchema` (`./types`); commune JSON + `wage_zones.json`.
- Produces:
  - `load-communes.ts`: `async function loadCommuneFiles(): Promise<CommuneFile[]>`, `const COMMUNES_DIR: string`.
  - `build.ts`: writes `public/geo/communes.geojson` (one `FeatureCollection`) and `public/geo/match-report.json`.

- [ ] **Step 1: Write the commune loader**

```ts
// scripts/geo-map/load-communes.ts
import { readdir, readFile } from "node:fs/promises";
import { DATA_DIR } from "./extract-pdf-text";
import type { CommuneFile } from "../../src/server/tools/geo-map/types";

export const COMMUNES_DIR = `${DATA_DIR}/communes`;

export async function loadCommuneFiles(): Promise<CommuneFile[]> {
  const names = (await readdir(COMMUNES_DIR)).filter((n) => n.endsWith(".json"));
  const files = await Promise.all(
    names.map(async (n) => JSON.parse(await readFile(`${COMMUNES_DIR}/${n}`, "utf8")) as CommuneFile),
  );
  return files;
}
```

- [ ] **Step 2: Write the build orchestrator**

```ts
// scripts/geo-map/build.ts
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { loadCommuneFiles } from "./load-communes";
import { WageZonesSchema } from "../../src/server/tools/geo-map/types";
import { matchAll } from "../../src/server/tools/geo-map/match";
import { enrichCommunes } from "../../src/server/tools/geo-map/enrich";
import { simplifyFeature, DEFAULT_TOLERANCE } from "../../src/server/tools/geo-map/simplify";
import { buildMatchReport } from "../../src/server/tools/geo-map/report";

async function main() {
  const root = process.cwd();
  const wage = WageZonesSchema.parse(JSON.parse(await readFile(resolve(root, "data/geo/wage_zones.json"), "utf8")));
  const files = await loadCommuneFiles();
  const matches = matchAll(files, wage);
  const features = enrichCommunes(files, matches).map((f) => simplifyFeature(f, DEFAULT_TOLERANCE));
  const fc = { type: "FeatureCollection", features };

  await mkdir(resolve(root, "public/geo"), { recursive: true });
  await writeFile(resolve(root, "public/geo/communes.geojson"), JSON.stringify(fc), "utf8");

  const report = buildMatchReport(files, matches, [
    "Names lower-cased, diacritics removed (đ→d), admin prefixes (Phường/Xã/...) stripped, whitespace collapsed.",
    "Matching is province-scoped; commune names that repeat across provinces never match globally.",
    "Communes not listed in the decree fall back to the lowest-wage zone present in their province.",
    `Geometry simplified with turf tolerance ${DEFAULT_TOLERANCE}.`,
  ]);
  await writeFile(resolve(root, "public/geo/match-report.json"), JSON.stringify(report, null, 2), "utf8");

  console.log(`Wrote ${features.length} features; report:`, { total: report.total, byMethod: report.byMethod });
}
main().catch((e) => { console.error(e); process.exit(1); });
```

- [ ] **Step 3: Run the build against real data**

Run:
```bash
cd "/Users/tuanhungnguyen/Desktop/png-test /png-tool-host"
pnpm exec tsx scripts/geo-map/build.ts
ls -lh public/geo/communes.geojson
```
Expected: logs `Wrote ~3300 features` and a `byMethod` breakdown with `unmatched` at or near 0; `communes.geojson` exists and is substantially smaller than the 9.4 MB raw source. If unmatched is high, inspect a sample with `node -e` and tighten `parseAnnex`/`normalizeName`; if the file is too large, lower `DEFAULT_TOLERANCE` (e.g. 0.002) and re-run.

- [ ] **Step 4: Write an output guard test**

```ts
// scripts/geo-map/__tests__/build-output.test.ts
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
```

- [ ] **Step 5: Run the guard test and commit**

Run: `pnpm vitest run scripts/geo-map/__tests__/build-output.test.ts`
Expected: PASS (2 tests).

```bash
git add scripts/geo-map/load-communes.ts scripts/geo-map/build.ts scripts/geo-map/__tests__/build-output.test.ts public/geo/communes.geojson public/geo/match-report.json
git commit -m "feat(geo-map): build static GeoJSON + match report from real data"
```

---

### Task 12: Registry entry, route, and page shell

**Files:**
- Modify: `src/server/tool-registry.ts` (flip `geo-map` to `status: "live"`, ensure `route: "/geo-map"`)
- Create: `app/(tools)/geo-map/page.tsx`
- Create: `src/modules/geo-map/wage-palette.ts`
- Test: `src/modules/geo-map/__tests__/wage-palette.test.ts`

**Interfaces:**
- Consumes: `Zone` from `src/server/tools/geo-map/types`; the existing `PageHeader` component from Plan A.
- Produces:
  - `wage-palette.ts`: `const ZONE_COLORS: Record<Zone, string>`; `function zoneColor(zone: Zone | null): string` (null → neutral gray `#cccccc`).
  - `app/(tools)/geo-map/page.tsx`: a server component rendering `PageHeader` + a dynamically-imported `<MapView/>` (Task 13).

- [ ] **Step 1: Write the failing palette test**

```ts
// src/modules/geo-map/__tests__/wage-palette.test.ts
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm vitest run src/modules/geo-map/__tests__/wage-palette.test.ts`
Expected: FAIL — `Cannot find module '../wage-palette'`.

- [ ] **Step 3: Implement palette, page, and flip the registry**

```ts
// src/modules/geo-map/wage-palette.ts
import type { Zone } from "@/server/tools/geo-map/types";

export const ZONE_COLORS: Record<Zone, string> = {
  I: "#3b2f8c",   // highest wage — deep lavender
  II: "#5e6ad2",
  III: "#8e97e6",
  IV: "#c7ccf3",  // lowest wage — pale
};

export function zoneColor(zone: Zone | null): string {
  return zone ? ZONE_COLORS[zone] : "#cccccc";
}
```

```tsx
// app/(tools)/geo-map/page.tsx
import dynamic from "next/dynamic";
import { PageHeader } from "@/components/shared/page-header";

const MapView = dynamic(() => import("@/modules/geo-map/map-view").then((m) => m.MapView), {
  ssr: false,
  loading: () => <div className="p-6 text-ink-muted">Loading map…</div>,
});

export default function GeoMapPage() {
  return (
    <div className="flex h-full flex-col">
      <PageHeader title="Geo Wage Map" subtitle="2026 minimum wage by commune (NĐ 293/2025)" />
      <div className="relative min-h-0 flex-1">
        <MapView />
      </div>
    </div>
  );
}
```

Edit `src/server/tool-registry.ts`: change the `geo-map` entry to `status: "live"` and `route: "/geo-map"` (leave the others intact). If the `PageHeader` import path differs in Plan A, match the actual export.

- [ ] **Step 4: Run the palette test**

Run: `pnpm vitest run src/modules/geo-map/__tests__/wage-palette.test.ts`
Expected: PASS (1 test).

- [ ] **Step 5: Commit**

```bash
git add src/server/tool-registry.ts app/\(tools\)/geo-map/page.tsx src/modules/geo-map/wage-palette.ts src/modules/geo-map/__tests__/wage-palette.test.ts
git commit -m "feat(geo-map): route, page shell, palette; flip registry to live"
```

---

### Task 13: React-Leaflet map view (choropleth + population toggle + tooltip + legend)

**Files:**
- Create: `src/modules/geo-map/map-view.tsx`
- Create: `src/modules/geo-map/legend.tsx`
- Modify: `app/globals.css` (append `@import "leaflet/dist/leaflet.css";` at the top of the file)

**Interfaces:**
- Consumes: `react-leaflet` (`MapContainer`, `TileLayer`, `GeoJSON`), `zoneColor` + `ZONE_COLORS` from `./wage-palette`, the static `public/geo/communes.geojson`.
- Produces:
  - `function MapView(): JSX.Element` — client component (`"use client"`); fetches `/geo/communes.geojson`, renders choropleth by zone, a toggle switching fill to a population gradient, per-feature hover tooltip, and a `<Legend/>`.
  - `function Legend(props: { mode: "wage" | "population" }): JSX.Element`

- [ ] **Step 1: Implement the map view**

```tsx
// src/modules/geo-map/map-view.tsx
"use client";
import { useEffect, useMemo, useState } from "react";
import { MapContainer, TileLayer, GeoJSON } from "react-leaflet";
import type { Feature } from "geojson";
import { zoneColor } from "./wage-palette";
import { Legend } from "./legend";
import type { CommuneFeatureProps } from "@/server/tools/geo-map/types";

type FC = { type: "FeatureCollection"; features: Array<Feature<any, CommuneFeatureProps>> };

function popColor(pop: number): string {
  // pale -> strong green by population bucket
  if (pop > 100000) return "#14532d";
  if (pop > 50000) return "#15803d";
  if (pop > 20000) return "#4ade80";
  if (pop > 5000) return "#bbf7d0";
  return "#f0fdf4";
}

export function MapView() {
  const [data, setData] = useState<FC | null>(null);
  const [mode, setMode] = useState<"wage" | "population">("wage");

  useEffect(() => {
    fetch("/geo/communes.geojson").then((r) => r.json()).then(setData);
  }, []);

  const style = useMemo(
    () => (feature?: Feature<any, CommuneFeatureProps>) => {
      const p = feature!.properties;
      const fill = mode === "wage" ? zoneColor(p.zone) : popColor(p.population);
      return { fillColor: fill, color: "#ffffff", weight: 0.3, fillOpacity: 0.75 };
    },
    [mode],
  );

  const onEach = useMemo(
    () => (feature: Feature<any, CommuneFeatureProps>, layer: any) => {
      const p = feature.properties;
      const wage = p.wageMonthly ? p.wageMonthly.toLocaleString("vi-VN") + " đ" : "—";
      layer.bindTooltip(
        `<strong>${p.name}</strong><br/>${p.province}<br/>Vùng ${p.zone ?? "?"} · ${wage}<br/>Dân số: ${p.population.toLocaleString("vi-VN")}`,
        { sticky: true },
      );
    },
    [],
  );

  return (
    <div className="absolute inset-0">
      <div className="absolute right-3 top-3 z-[1000] flex gap-2 rounded-md bg-canvas/90 p-1 shadow">
        <button
          className={`rounded px-3 py-1 text-sm ${mode === "wage" ? "bg-primary text-primary-foreground" : "text-ink-muted"}`}
          onClick={() => setMode("wage")}
        >Wage</button>
        <button
          className={`rounded px-3 py-1 text-sm ${mode === "population" ? "bg-primary text-primary-foreground" : "text-ink-muted"}`}
          onClick={() => setMode("population")}
        >Population</button>
      </div>
      <MapContainer center={[16.0, 107.5]} zoom={6} preferCanvas style={{ height: "100%", width: "100%" }}>
        <TileLayer
          attribution='&copy; OpenStreetMap'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {data && <GeoJSON key={mode} data={data as never} style={style as never} onEachFeature={onEach as never} />}
      </MapContainer>
      <Legend mode={mode} />
    </div>
  );
}
```

```tsx
// src/modules/geo-map/legend.tsx
import { ZONE_COLORS } from "./wage-palette";

export function Legend({ mode }: { mode: "wage" | "population" }) {
  return (
    <div className="absolute bottom-4 left-3 z-[1000] rounded-md bg-canvas/90 p-3 text-xs shadow">
      {mode === "wage" ? (
        <>
          <div className="mb-1 font-medium">Minimum wage zone</div>
          {(["I", "II", "III", "IV"] as const).map((z) => (
            <div key={z} className="flex items-center gap-2">
              <span className="inline-block h-3 w-3 rounded-sm" style={{ background: ZONE_COLORS[z] }} />
              <span>Vùng {z}</span>
            </div>
          ))}
        </>
      ) : (
        <>
          <div className="mb-1 font-medium">Population</div>
          <div>pale → dark = low → high</div>
        </>
      )}
    </div>
  );
}
```

Append to the **top** of `app/globals.css`:
```css
@import "leaflet/dist/leaflet.css";
```

- [ ] **Step 2: Manually verify it renders**

Run:
```bash
cd "/Users/tuanhungnguyen/Desktop/png-test /png-tool-host"
pnpm dev
```
Open `http://localhost:3000/geo-map` (use the app's actual dev port). Expected: the map paints Vietnam communes colored by zone; the Wage/Population toggle re-colors; hovering a commune shows name, province, zone, wage, population. (No automated test — this is a visual checkpoint; if rendering is blank, confirm `public/geo/communes.geojson` is served at `/geo/communes.geojson` and that leaflet CSS imported.)

- [ ] **Step 3: Commit**

```bash
git add src/modules/geo-map/map-view.tsx src/modules/geo-map/legend.tsx app/globals.css
git commit -m "feat(geo-map): React-Leaflet choropleth with wage/population toggle, tooltips, legend"
```

---

### Task 14: Match-report panel

**Files:**
- Create: `src/modules/geo-map/match-report-panel.tsx`
- Modify: `app/(tools)/geo-map/page.tsx` (render the panel beside/under the map)

**Interfaces:**
- Consumes: the static `public/geo/match-report.json`; the existing `Card` component from Plan A.
- Produces: `function MatchReportPanel(): JSX.Element` — client component fetching `/geo/match-report.json`, showing totals (`total`, `byMethod`, `residual`, `unmatched`) and the normalization `rules`.

- [ ] **Step 1: Implement the panel**

```tsx
// src/modules/geo-map/match-report-panel.tsx
"use client";
import { useEffect, useState } from "react";
import type { MatchReport } from "@/server/tools/geo-map/report";

export function MatchReportPanel() {
  const [r, setR] = useState<MatchReport | null>(null);
  useEffect(() => {
    fetch("/geo/match-report.json").then((res) => res.json()).then(setR);
  }, []);
  if (!r) return null;
  return (
    <div className="rounded-lg border border-hairline bg-surface-1 p-4 text-sm">
      <div className="mb-2 font-medium">Match report</div>
      <ul className="space-y-1 text-ink-muted">
        <li>Total communes: {r.total}</li>
        <li>Exact: {r.byMethod.exact ?? 0} · Fuzzy: {r.byMethod.fuzzy ?? 0}</li>
        <li>Residual fallback: {r.residual}</li>
        <li>Unmatched: {r.unmatched}</li>
      </ul>
      <div className="mt-3 mb-1 font-medium">Normalization rules</div>
      <ul className="list-disc space-y-1 pl-5 text-ink-muted">
        {r.rules.map((rule, i) => <li key={i}>{rule}</li>)}
      </ul>
    </div>
  );
}
```

Edit `app/(tools)/geo-map/page.tsx` to render `<MatchReportPanel/>` in a collapsible side column or below the map (e.g. wrap map + panel in a flex/grid; keep the map as the primary area).

- [ ] **Step 2: Manually verify**

Run `pnpm dev`, open `/geo-map`. Expected: panel shows the total ≈3,300, exact/fuzzy/residual counts, unmatched ≈0, and the rule list.

- [ ] **Step 3: Commit**

```bash
git add src/modules/geo-map/match-report-panel.tsx app/\(tools\)/geo-map/page.tsx
git commit -m "feat(geo-map): match-report panel"
```

---

### Task 15: Build wiring + README

**Files:**
- Modify: `package.json` (add `geo:build` script)
- Modify: `README.md` (geo-map run + perf notes)

**Interfaces:**
- Consumes: `scripts/geo-map/extract-wage-zones.ts`, `scripts/geo-map/build.ts`.
- Produces: `pnpm geo:build` regenerates `data/geo/wage_zones.json` then `public/geo/*`. Committed outputs make this optional for a clean demo.

- [ ] **Step 1: Add the build script**

In `package.json` `scripts`, add:
```json
"geo:build": "tsx scripts/geo-map/extract-wage-zones.ts && tsx scripts/geo-map/build.ts"
```

- [ ] **Step 2: Document it in README**

Append a "Geo Wage Map (tool #2)" section to `README.md`:
- Data source: NĐ 293/2025/NĐ-CP (annex = commune→zone, body = zone rates) + commune boundary JSON.
- Regenerate artifacts: `pnpm geo:build` (otherwise the committed `public/geo/*` are used).
- Performance: geometry simplified at build time with turf tolerance `0.001`, emitted as ONE `FeatureCollection`; note the resulting `communes.geojson` size vs the 9.4 MB raw source, served as a static gzipped asset and drawn on a Leaflet canvas (`preferCanvas`).
- Assumption: communes absent from the decree fall back to the lowest-wage zone present in their province.

- [ ] **Step 3: Verify a clean build still serves the map**

Run:
```bash
cd "/Users/tuanhungnguyen/Desktop/png-test /png-tool-host"
pnpm geo:build && pnpm build
```
Expected: both succeed; `next build` includes `/geo-map`.

- [ ] **Step 4: Commit**

```bash
git add package.json README.md
git commit -m "docs(geo-map): build script and README run/perf notes"
```

---

### Task 16 (STRETCH — optional, only if time): factory-siting lens + province roll-up

**Files:**
- Create: `src/modules/geo-map/factory-lens.ts`
- Test: `src/modules/geo-map/__tests__/factory-lens.test.ts`
- Modify: `src/modules/geo-map/map-view.tsx` (add a third mode "factory")

**Interfaces:**
- Consumes: `CommuneFeatureProps`.
- Produces: `function isFactoryTarget(p: { wageMonthly: number | null; population: number }, opts?: { maxWage?: number; minPop?: number }): boolean` — true when wage is low (≤ `maxWage`, default 3_700_000) AND population is high (≥ `minPop`, default 50_000).

- [ ] **Step 1: Write the failing test**

```ts
// src/modules/geo-map/__tests__/factory-lens.test.ts
import { describe, it, expect } from "vitest";
import { isFactoryTarget } from "../factory-lens";

describe("isFactoryTarget", () => {
  it("flags low-wage high-population communes", () => {
    expect(isFactoryTarget({ wageMonthly: 3700000, population: 120000 })).toBe(true);
    expect(isFactoryTarget({ wageMonthly: 5310000, population: 120000 })).toBe(false);
    expect(isFactoryTarget({ wageMonthly: 3700000, population: 1000 })).toBe(false);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm vitest run src/modules/geo-map/__tests__/factory-lens.test.ts`
Expected: FAIL — `Cannot find module '../factory-lens'`.

- [ ] **Step 3: Write minimal implementation**

```ts
// src/modules/geo-map/factory-lens.ts
export function isFactoryTarget(
  p: { wageMonthly: number | null; population: number },
  opts: { maxWage?: number; minPop?: number } = {},
): boolean {
  const maxWage = opts.maxWage ?? 3_700_000;
  const minPop = opts.minPop ?? 50_000;
  return p.wageMonthly !== null && p.wageMonthly <= maxWage && p.population >= minPop;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm vitest run src/modules/geo-map/__tests__/factory-lens.test.ts`
Expected: PASS (1 test). Then add a "Factory" toggle mode in `map-view.tsx` that highlights features where `isFactoryTarget(p)` is true (e.g. red outline / high opacity, others dimmed).

- [ ] **Step 5: Commit**

```bash
git add src/modules/geo-map/factory-lens.ts src/modules/geo-map/__tests__/factory-lens.test.ts src/modules/geo-map/map-view.tsx
git commit -m "feat(geo-map): stretch factory-siting lens (low-wage + high-population)"
```

---

## Self-Review

**Spec coverage:**
- Interactive map of all communes → Tasks 11–13. ✓
- Wage choropleth by zone → Tasks 12 (palette) + 13. ✓
- Toggleable population/density layer → Task 13. ✓
- Hover tooltip (name, province, zone, wage, population) → Task 13. ✓
- Match report (matched/residual/unmatched/rules) → Tasks 10 + 14. ✓
- Wage extraction from PDF text, OCR fallback → Tasks 5 + 6. ✓
- Annex prose parse + body rates → Task 4. ✓
- Vietnamese name normalization → Task 3. ✓
- Province-scoped matching + residual fallback → Task 7. ✓
- Enrich + one FeatureCollection → Tasks 8 + 11. ✓
- Build-time geometry simplification → Tasks 9 + 11. ✓
- Committed `wage_zones.json` → Task 6. ✓
- Registry flip to live + route → Task 12. ✓
- Railway static serving + build wiring + README → Task 15. ✓
- Stretch (factory lens, province roll-up) → Task 16. ✓

**Placeholder scan:** No TBD/TODO/"handle edge cases"; every code step shows real code; every run step gives a command + expected output.

**Type consistency:** `Zone`/`CommuneMatch`/`CommuneFeatureProps`/`WageZones` defined in Task 2 and consumed unchanged in Tasks 4/7/8/10/12/13/14. `CommuneFeature` defined in Task 8, consumed in Task 9 + Task 11. `MatchReport` defined in Task 10, consumed in Task 14. `extractPdfText`/`ANNEX_PDF`/`BODY_PDF`/`DATA_DIR` defined in Task 5, consumed in Tasks 6 + 11(loader). `matchAll`/`enrichCommunes`/`simplifyFeature`/`buildMatchReport` signatures consistent between definition and `build.ts`. `zoneColor`/`ZONE_COLORS` defined Task 12, consumed Task 13. Naming consistent throughout.
