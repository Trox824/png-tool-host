# PNG Tool Host — Master Data Cleaner (Tool #1) — Design

**Date:** 2026-06-30
**Status:** Approved design, pre-implementation
**Repo:** `/Users/tuanhungnguyen/Desktop/png-test /png-tool-host`

## 1. Problem

PNG VN has three data "islands" exported from different systems — **Sales**, **Material**,
**Production** — plus a messy shared drive. IDs, buyer names, dates, quantities, prices, and styles
do not line up. The same style appears as `ST-1024 / ST1024 / STYLE 1024 / ST 1024`; the same buyer
as `Costco / COSTCO WHOLESALE / Costco US`. We must turn this into **trusted master data** and flag
every record a human must check.

This is the CORE task of `png_live_test`, delivered as a hosted web tool rather than a Python script.

## 2. Goals / Non-goals

**Goals**
- A tool host (platform shell) that can hold multiple tools. Tool #1 = Master Data Cleaner. Tool #2
  slot = Geo Map (later, not this session).
- Upload the source files in the browser → one-shot server-side entity resolution → view results in
  rich tables → download the full `output/` bundle as a ZIP.
- Produce exactly the README deliverables: master tables with generated IDs, `crosswalk_ids.csv`,
  cleaned facts, and a data-quality report with a human-review queue.
- Visual style matches ezOTA (Linear design language).

**Non-goals (this session)**
- No database, no persistence of runs. One-shot in-memory processing.
- No auth / multi-tenant.
- No Python runtime. All cleaning logic in TypeScript.
- Geo Map tool is only a nav slot.
- NAS reorg (stretch B) is out of scope; nas_manifest classification noted for the future only.

## 3. Decisions (locked)

| Decision | Choice |
|---|---|
| Cleaning engine | All TypeScript, runs server-side in a tRPC mutation |
| Input | Upload-driven; all 3 island CSVs + `buyer_aliases.csv` together |
| Workflow | One-shot: process → view → download. No persistence, no review editing. |
| Auth | None (single user) |
| Database | None (in-memory) |
| Upload formats | CSV only |
| Output | View in TanStack tables + download ZIP of all output CSVs + `data_quality_report.md` |
| Hosting | Railway |

## 4. Stack

Single Next.js app, T3-flavored: **Next.js (App Router) + tRPC + Zod + Tailwind v4 + TanStack
Query + TanStack Table v8 + shadcn/ui (new-york) + lucide + sonner + papaparse + jszip**.

**Diff vs ezOTA (intentionally a different stack):** ezOTA is a Next FE + separate NestJS backend +
TanStack Query/axios + Prisma. Ours collapses to a single Next app with tRPC as the API layer, no
separate backend, no Prisma, no auth. The **visual layer is copied** from ezOTA: `globals.css` Linear
tokens, shadcn new-york components, the shared `DataTable`, sidebar shell, `page-header`,
`status-badge`.

## 5. Architecture

Three layers, strict isolation:

```
UI (app/(tools)/master-data/*)         renders result, never computes
   │ tRPC
API (src/server/api/routers/*)         thin adapter: validate input, call engine, return result
   │ plain function call
Engine (src/server/tools/master-data/) pure functions, no I/O, fully unit-tested
```

- **Tool registry** `src/server/tool-registry.ts` — single source of `{id,name,icon,route,status}`.
  Host sidebar + home directory read from it. Adding tool #2 = one entry + one route + its own
  `server/tools/geo-map/` folder; zero edits to tool #1.
- **Engine is pure:** input = parsed rows (arrays of objects), output = result object. No file or
  network I/O inside the engine, so every rule is unit-testable in isolation.
- **Data flow:** client reads uploaded file text (FileReader) → sends raw CSV strings via tRPC
  mutation → server parses (papaparse) + runs pipeline → returns one typed result object → client
  renders tabs and builds the ZIP from that object (jszip, client-side).

### File layout
```
src/
  server/
    tool-registry.ts
    api/
      trpc.ts, root.ts
      routers/master-data.ts          # process mutation
    tools/master-data/
      types.ts          # Zod schemas + TS types for inputs and result
      parse.ts          # papaparse wrappers, role detection
      normalize.ts      # qty, price, date, currency, text, status, line, color/uom
      resolve-customer.ts
      resolve-style.ts
      resolve-material.ts
      buyer-po.ts       # normalize + prefix->customer + numeric core join key
      crosswalk.ts      # build crosswalk rows + confidence
      facts.ts          # build cleaned fact tables linked to master ids
      dedupe.ts         # post-normalization duplicate detection
      dq-report.ts      # counts, dups, unmatched, invalid dates, review queue, markdown
      pipeline.ts       # orchestrates all of the above
      __tests__/        # vitest, README fixtures
  components/
    ui/*                # shadcn new-york (copied/generated)
    shared/data-table.tsx, page-header.tsx, status-badge.tsx, app-sidebar.tsx, ...
  app/
    layout.tsx, globals.css (Linear tokens)
    (host)/page.tsx                    # tool directory
    (tools)/master-data/page.tsx       # upload + results
```

## 6. The engine — cleaning & resolution rules

All rules below are grounded in the actual source data.

### 6.1 Source files & roles
| File | record id | buyer | style | material | buyer_po | qty | price | currency | dates |
|---|---|---|---|---|---|---|---|---|---|
| sales_orders | `sales_order_no` | `buyer_name` | `style_code` | — | `buyer_po` | `order_qty` | `unit_price` | `currency` | `order_date`,`ship_date` |
| production_orders | `prod_order_no` | `buyer` | `style_ref` | — | `buyer_po_ref` | `planned_qty`,`actual_qty` | — | — | `start_date`,`finish_date` |
| material_purchases | `material_po_no` | — (derive from PO) | `related_style` | `material_code` | `buyer_po` | `qty` | `unit_cost` | `currency` | `order_date` |

Role auto-detected from headers; manual override allowed in the upload UI.

### 6.2 Value normalization

- **Quantity** (`order_qty`/`planned_qty`/`actual_qty`/`qty`): trim → strip thousands commas →
  strip unit suffix (`pcs`) → drop `.0` → integer. Handles `"2,400"`, `"12000 pcs"`, ` 5000 `,
  `8000.0`. Blank → null (not 0). Production `actual_qty` often blank or `0` (not-started marker) —
  keep as null vs 0 distinction.
- **Price/cost** (`unit_price`/`unit_cost`): comma-decimal vs thousands heuristic —
  **comma + exactly 2 trailing digits → decimal** (`"3,25"`→3.25, `"1,20"`→1.20);
  comma + 3 trailing digits → thousands separator. Dot decimals pass through.
- **Currency**: uppercase. All values are USD here.
- **Date** (all date columns): try formats in order — ISO `YYYY-MM-DD`, `YYYY/MM/DD`, `YYYY.MM.DD`,
  `DD-Mon-YY`, then slash `?/?/YYYY`. Slash order is ambiguous and **mixed within a single file**:
  disambiguate per token by testing which component exceeds 12 (`18/05/2025`→D/M; `1/22/2025`→M/D).
  Truly ambiguous (`4/12/2025`) → parse with a per-column default but **flag to review**. Output ISO.
  Blank → null. Unparseable → null + invalid-date flag.
- **Text** (match keys): trim, collapse internal whitespace, lowercase, strip Vietnamese diacritics
  (`Dệt May Hà Nội`, `Mét`) for comparison only; preserve original for display.
- **Status**: trim + collapse + title-case to canonical set {Confirmed, Draft, In Progress, Planned,
  Finished}. (`CONFIRMED`→`Confirmed`.)
- **Production `line`**: normalize `L#`/`Line #`/`line#` → `L#`.
- **color / uom** (material): casing normalize; `uom` map `Mét`/`meter`/`m`→`m`, plus `kg`, `pcs`.

### 6.3 Customer resolution
- Build alias index from `buyer_aliases.csv` keyed on `lower(trim(collapse_ws(alias)))` →
  canonical_customer. Canonicals: Costco, Target, Walmart, Decathlon, New Era, MLB.
- Resolve each raw buyer: exact (case-sensitive) → `exact_alias` (1.00); else normalized
  (ci + ws-collapse) lookup → `normalized_code` (0.95). This resolves **every** raw value in the
  dataset (incl. `WAL-MART`, `KIRKLAND COSTCO`, `MAJOR LEAGUE BASEBALL`).
- Material has no buyer column → derive customer from buyer_po prefix (§6.5).
- `fuzzy_token` (token/edit-distance) is a safety net for unseen spellings only.
- Assign master ids `CUST-0001…` ordered deterministically (by canonical name).

### 6.4 Style resolution
- Normalize: trim → collapse ws → upper → strip separators `[\s\-_.]` → split alpha-prefix +
  numeric-suffix → map prefix synonym `STYLE → ST` → canonical `PREFIX-NUMBER`.
- **DCT-4420 family special case** (the hard one): variants `dct-4420`, `DCT 4420`, `DCT4420`,
  `DC T4420` (internal space), `STYLE T4420`, `STYLE-T4420` all → `DCT-4420`. Use an explicit
  rule that detects the `T4420` / `4420` core and maps to `DCT-4420` rather than relying on generic
  prefix logic (generic logic would wrongly produce `ST-T4420`).
- **Never infer style from a bare 4-digit number** (e.g. `2025` collides with the year).
- 8 canonical styles expected: ST-1024, ST-2025, ST-3090, ST-5555, ST-6611, ST-7788, ST-8800,
  DCT-4420. `style_desc` is a secondary signal only (it is itself inconsistent).
- Assign `STYLE-0001…`.

### 6.5 buyer_po as join key
- Normalize: `upper(trim(remove [\s\-]))` → match `^([A-Z]{3})(\d{6})$`. Group 1 = customer prefix,
  group 2 = canonical order key.
- Prefix→customer (consistent in data): WAL→Walmart, COS→Costco, DEC→Decathlon, NEW→New Era,
  MLB→MLB, TAR→Target. `po_prefix` rule, confidence 0.90.
- Numeric core (group 2) is the cross-file join id (sales↔production↔material). Used to link facts
  and to derive/cross-check customer (especially material rows with no buyer).
- Blank buyer_po (6 material rows) → cannot link → fall back to style; flag if still unresolved.

### 6.6 Material resolution
- `material_code`: de-hyphenate to canonical with hyphen reinserted, **preserve leading zeros**
  (`TRIM09`→`TRIM-09`, `YRN03`→`YRN-03`). `normalized_code` (0.95).
- `material_code → material_desc` is internally consistent → reliable key. 6 canonicals:
  FAB-55, FAB-77, FAB-88, TRIM-09, TRIM-21, YRN-03. Assign `MAT-0001…`.

### 6.7 Crosswalk
One row per source record per entity reference:
`source_system, source_record_id, entity_type, raw_key, master_id, match_rule, confidence, notes`.
`entity_type` ∈ {customer, style, material}.

### 6.8 Dedupe
Run **after** normalization. Sales has 4 duplicate `sales_order_no` (SO-009, SO-033, SO-039, SO-048)
where the pairs differ only by buyer alias / style spelling / qty format — these become regression
fixtures. Keep first, mark duplicates in the DQ report. Production rows sharing a buyer_po are line
splits, **not** duplicates.

### 6.9 Confidence & review thresholds
| match_rule | confidence |
|---|---|
| exact_alias | 1.00 |
| normalized_code | 0.95 |
| po_prefix | 0.90 |
| fuzzy_token | 0.60–0.85 |
| unmatched | 0.00 |

- Auto-accept ≥ 0.90. **< 0.80 → human review queue.**
- Cross-signal boost: buyer alias + buyer_po prefix + style all agree → 1.00. Buyer alias vs
  buyer_po prefix **disagree** → drop < 0.80 and flag.
- Ambiguous slash-dates → review regardless of entity confidence.
- DCT-4420 collapse covered by a unit-test guard.

## 7. Outputs (the `output/` bundle, downloaded as ZIP)

- `master_customer.csv` (`CUST-0001`), `master_style.csv` (`STYLE-0001`), `master_material.csv` (`MAT-0001`)
- `crosswalk_ids.csv` (§6.7 columns)
- `fact_sales_clean.csv`, `fact_material_clean.csv`, `fact_production_clean.csv` — normalized
  dates/qty/currency, linked to master ids + canonical order key
- `data_quality_report.md` — row counts by source, # customers/styles/materials created, duplicates,
  unmatched records, invalid dates, low-confidence matches, and **top records needing human review**

## 8. UI

- **Host shell:** ezOTA Linear sidebar driven by the tool registry. Home = tool directory cards.
- **Master Data Cleaner page:**
  1. Upload zone — 4 drop targets (sales/material/production/buyer_aliases) with auto role detection
     + manual override; "Process" button.
  2. Results — tabs: Customers · Styles · Materials · Crosswalk · Sales · Material · Production ·
     **Review queue** · **DQ report**. Each table = shared TanStack `DataTable` (sort, global filter,
     column filter, pagination). Confidence/flag columns use `status-badge`.
  3. "Download ZIP" builds the bundle client-side from the result object.

## 9. Error handling

- Missing required column for a detected role → clear inline error, no crash.
- Per-file parse errors surfaced to the user.
- Dirty rows are **quarantined to the review queue, never silently dropped** (safety is a scoring
  criterion). The pipeline never throws on dirty data.

## 10. Testing

Vitest unit tests on `normalize` + resolvers using exact README/data fixtures:
- Style family: `ST-1024 / ST1024 / STYLE 1024 / ST 1024` → one id; `DC T4420 / STYLE T4420 / dct-4420`
  → `DCT-4420`; `2025`-as-style never inferred from a bare number.
- Buyer aliases: `WAL-MART`, `KIRKLAND COSTCO`, `M.L.B`, `TGT USA` → correct canonical.
- Quantity: `"12,000"`, `"12000 pcs"`, ` 5000 `, `8000.0` → ints; blank vs 0.
- Price: `"3,25"`→3.25, `"1,20"`→1.20 vs `3.25` passthrough.
- Dates: every format in §6.2; ambiguous slash flagged.
- Dedupe: SO-009/033/039/048 collapse after normalization.
These directly power demo asks #2 (style collapse) and #3 (one messy record matched).

## 11. Deployment (Railway)

- Next.js app, `next build` / `next start`. Nixpacks auto-detect, or a Dockerfile mirrored from
  ezOTA's web Dockerfile.
- No env vars required (no DB, no auth). Public repo.

## 12. Future (out of scope now)

- Tool #2 Geo Map (provinces/communes mapping) — new registry entry + route + `server/tools/geo-map/`.
- NAS reorg (stretch B): classify `nas_manifest` by filename + text_snippet (techpack/BOM/invoice/PO/
  plan; drop HR/scan noise), link via buyer_po prefix + style code, **trust PO prefix over filename
  label**, dry-run reorg plan.
