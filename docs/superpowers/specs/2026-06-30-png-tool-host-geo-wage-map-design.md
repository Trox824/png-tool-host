# PNG Tool Host — Geo Wage Map (Tool #2) — Design

**Date:** 2026-06-30
**Status:** Approved design, pre-implementation
**Repo:** `/Users/tuanhungnguyen/Desktop/png-test /png-tool-host`
**Related:** Tool #1 spec `2026-06-30-png-tool-host-master-data-cleaner-design.md` (shares the host shell)

## 1. Problem

Build an interactive map of **all communes (xã/phường) of Vietnam** showing, per commune:
- the **2026 minimum wage** (derived from its official wage zone I/II/III/IV), and
- its **population / density**.

Used for factory-site decisions. This is the CORE of `png_geomap_test`, delivered as tool #2 inside
the same Next.js tool host.

The genuinely hard part is **name standardization & province-scoped matching** between the decree's
commune list and the commune-boundary JSON — diacritics vs ASCII, admin prefixes (`Phường/Xã`),
spacing/casing, the 2025 administrative reform, and commune names that **repeat across provinces**.

## 2. Goals / Non-goals

**Goals**
- Tool #2 in the host: an interactive choropleth map of all ~3,300 communes.
- Wage choropleth (color by zone or monthly VND) + a toggleable population/density layer.
- Hover tooltip: commune name, province, zone, monthly wage, population.
- A match report: # matched to a decree zone, # fell to residual, # unmatched, normalization rules.
- One optimized GeoJSON FeatureCollection, geometry simplified for browser performance.

**Non-goals (this session)**
- No live PDF upload (extraction is a committed pre-step).
- No DB, no auth.
- Stretch (low-wage + high-population highlight, province roll-up) only if time remains.

## 3. Decisions (locked)

| Decision | Choice |
|---|---|
| Wage extraction | **Pre-extract once → commit JSON.** Parse embedded PDF text layer (verified complete); OCR only as fallback. |
| Map library | **React-Leaflet** (with simplified GeoJSON) |
| Geometry | **Build-time precompute**: simplify polygons + join wage+population → one static GeoJSON |
| Plan structure | Two plans, **shared host shell** (shell built in tool #1 plan; geomap plugs in) |
| Auth / DB | None |
| Hosting | Railway (static assets served by Next) |

## 4. Key data findings (verified)

- **PDFs have a clean embedded text layer** — `pdftotext` returns proper Vietnamese with diacritics.
  Annex = **22.7k chars**, body = **8.5k chars**. **OCR is not required**; it is a fallback only.
- **Annex is structured prose**, not tables. Pattern per province:
  `N. (Thành phố|Tỉnh) <Province>` then one or more `Vùng <I|II|III|IV>, gồm các (phường|xã) <name>, <name>, …`
  (lists wrap across lines). All **34 post-2025 provinces** present (`1. Thành phố Hà Nội` …
  `34. Tỉnh Cà Mau`). Zone mention counts: I×6, II×24, III×33, IV×31 — **not every province lists
  every zone**, so a residual default is required.
- **Body zone → monthly VND rates** (đồng/tháng): **Vùng I 5.310.000, II 4.730.000, III 4.140.000,
  IV 3.700.000** (hourly rates also present). Plus residual-zone rules.
- **Commune JSON** (`data/communes/{provinceId}.json`):
  `{ provinceId, provinceName, wards: [ { id, name, type ("Phường"/"Xã"), area, population, density,
  center:[lon,lat], polygons } ] }`. 34 files, ~9.4 MB total, ~3,300 communes. `polygons` =
  MultiPolygon (list of polygons → rings → `[lon,lat]`). Province 01 (Hà Nội) = 126 wards.
- `provinces.json` (572 KB) = upstream province reference (id/name/type/slug/area/population), helper
  for province id↔name reconciliation.

## 5. Architecture

Two phases: an **offline build step** (run once, output committed/served static) and the **runtime
React map**. Engine logic is pure TS and unit-tested, isolated from rendering — mirrors tool #1.

```
BUILD (scripts/geo-map/build.ts, run via tsx)
  extract-wage.ts   parse annex prose -> {province -> {zone -> [commune names]}}; parse body -> zone rates
  match.ts          province-scoped name match: decree names -> commune JSON ids
  enrich.ts         attach zone + monthly wage + population/density to each commune; residual fallback
  simplify.ts       simplify polygons (mapshaper/turf), build ONE GeoJSON FeatureCollection
  report.ts         match report (matched/residual/unmatched counts + rules)
  -> public/geo/communes.geojson  (optimized)  +  public/geo/match-report.json
                                                +  data/geo/wage_zones.json (committed intermediate)

RUNTIME (app/(tools)/geo-map/page.tsx)
  React-Leaflet map loads the static FeatureCollection, renders choropleth + population layer,
  layer toggle, hover tooltips, legend. No server compute.
```

### File layout (added to the host)
```
src/server/tools/geo-map/
  types.ts            # zones, rates, commune feature props, Zod schemas
  extract-wage.ts     # annex prose parser + body rate parser  (PURE; input = text)
  normalize-name.ts   # Vietnamese name normalization (diacritics, prefixes, casing, spacing)
  match.ts            # province-scoped matching decree<->commune  (PURE)
  enrich.ts           # join wage+pop, residual fallback  (PURE)
  simplify.ts         # geometry simplification helpers
  report.ts           # match report builder
  __tests__/
scripts/geo-map/
  extract-pdf-text.ts # pdftotext/unpdf wrapper (+ OCR fallback shim) -> raw text
  build.ts            # orchestrates extract -> match -> enrich -> simplify -> write static outputs
app/(tools)/geo-map/
  page.tsx, map.tsx (dynamic import, ssr:false), legend.tsx, layer-toggle.tsx
public/geo/communes.geojson, public/geo/match-report.json
data/geo/wage_zones.json   # committed extraction result (deterministic, demo-safe)
```

## 6. The engine — extraction, matching, enrichment

### 6.1 Wage extraction (annex prose → zones)
- Get text via `extract-pdf-text.ts` (pdftotext or `unpdf`/`pdfjs-dist` in TS). **OCR fallback**
  (`pdftoppm` → tesseract `vie` or a vision-LLM) only if a page returns no text.
- Split into province blocks on `^\s*(\d{1,2})\.\s+(Thành phố|Tỉnh)\s+(.+)$`.
- Within a block, find `Vùng (I|II|III|IV), gồm các (phường|xã) <list>` segments; the list runs until
  the next `Vùng …` / next province / end, with line-wrap rejoined. Split names on commas, trim, drop
  trailing connectors. Result: `{ provinceKey -> { zone -> [communeName] } }`.
- Body: parse `Vùng I..IV` → monthly VND (`5.310.000` etc., strip dots → int) and hourly; capture
  residual-zone rule text.
- Persist to `data/geo/wage_zones.json` (committed). Build is reproducible.

### 6.2 Name normalization (`normalize-name.ts`)
Match key = lower → strip Vietnamese diacritics (NFD + remove combining marks; handle `đ→d`) →
remove admin prefixes (`Phường`, `Xã`, `Thị trấn`, `TP`, `Quận`, `Huyện`) → collapse whitespace →
remove punctuation. Keep original for display. Same normalizer used on both decree names and commune
JSON names so they meet in the same space.

### 6.3 Province-scoped matching (`match.ts`)
- Reconcile province: decree province name ↔ commune-file `provinceId/provinceName` (via
  `provinces.json` + normalizer). **Match communes only within the same province** — names repeat
  across provinces, so global matching is forbidden.
- Within a province, match normalized decree name → commune: exact normalized → high confidence;
  else fuzzy (token-set / edit distance) with threshold → medium; record method + score.
- **Residual fallback:** communes in the JSON not found in any decree zone for their province get the
  province **residual default zone** — the lowest zone present in that province (often IV). State the
  assumption in the match report and per feature (`source: "residual"`).
- Output per commune: `{ provinceId, communeId, zone, wageMonthly, matchMethod, confidence }`.

### 6.4 Enrichment + GeoJSON (`enrich.ts`, `simplify.ts`)
- Join zone + monthly wage + population/density onto each commune from the JSON.
- Simplify `polygons` (mapshaper `-simplify` or turf `simplify`, tunable tolerance; preserve
  topology where feasible) to cut payload from ~9.4 MB toward a browser-friendly size.
- Emit **one** `FeatureCollection`; each `Feature.properties` =
  `{ communeId, name, province, provinceId, zone, wageMonthly, population, density, area, matchMethod }`.

### 6.5 Match report (`report.ts`)
`public/geo/match-report.json` + a human-readable section: # communes total, # matched to a decree
zone (by method), # residual fallback, # unmatched (should be ~0), per-province match rate, and the
normalization rules applied.

## 7. UI (runtime)

- Host shell + sidebar (shared). Registry status flips Geo Map from "coming soon" → live.
- `map.tsx` (dynamic import, `ssr:false`) React-Leaflet:
  - **Wage choropleth** — fill by zone (4-step palette) or by monthly VND; legend.
  - **Population/density layer** — toggleable (graduated color/opacity).
  - **Hover tooltip** — commune name, province, zone, monthly wage, population.
  - Loads the static `communes.geojson` once; optional viewport-based render if perf needs it.
- A small "Match report" panel/tab reads `match-report.json`.

## 8. Performance

- Geometry simplified at build time; single FeatureCollection (not thousands of objects).
- GeoJSON served as a static asset (gzip). Document tolerance + resulting size in the README.
- If still heavy: render as canvas (Leaflet `preferCanvas`) and/or simplify more aggressively at low
  zoom.

## 9. Testing

Vitest on pure engine:
- `normalize-name`: `Ba Đình`→`ba dinh`, `Phường Cửa Nam`→`cua nam`, `Xã An Khánh`→`an khanh`, `đ→d`.
- `extract-wage`: a fixture annex snippet → correct `{province→{zone→[names]}}`; body snippet →
  `{I:5310000, II:4730000, III:4140000, IV:3700000}`.
- `match`: same commune name in two provinces resolves to the **right** province; residual fallback
  assigns the province's lowest present zone; fuzzy threshold behavior.

## 10. Deployment

Static GeoJSON + match report built at (or before) `next build`, served by the Next app on Railway.
No env vars. Build step `tsx scripts/geo-map/build.ts` wired into the build pipeline (or run once and
commit the outputs for a deterministic demo).

## 11. Stretch (only if time)

- Highlight **low-wage + high-population** communes (factory-siting lens).
- Province-level roll-up / filter.
