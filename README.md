# PNG Tool Host

A Next.js-powered web platform for enterprise data tools. Hosts **Tool #1: Master Data Cleaner** and **Tool #2: Geo Wage Map**.

## Overview

The PNG Tool Host is a containerized, no-database tool platform built on the T3 Stack. It provides a web interface for data processing pipelines, starting with the Master Data Cleaner—a tool that transforms messy Sales, Production, Material, and Buyer Alias CSV exports into trusted master data with full audit trails, confidence scoring, and review queues.

## Tech Stack

- **Framework:** Next.js 15 (App Router) + TypeScript
- **API:** tRPC 11 for end-to-end type-safe RPC
- **Data & State:** TanStack React Query + React 19
- **UI Components:** Radix UI, Tailwind CSS v4 (with PostCSS)
- **Tables:** TanStack React Table (headless table library)
- **File I/O:** PapaParse (CSV) + JSZip (bundling outputs)
- **Package Manager:** pnpm 10.20
- **Testing:** Vitest
- **Deployment:** Docker (standalone Next.js binary)

## Installation & Development

### Prerequisites
- Node.js 20+
- pnpm 10+

### Setup

```bash
# Install dependencies
pnpm install

# Development server (with Turbo)
pnpm dev
# Open http://localhost:3000

# Run tests
pnpm test

# Type check
pnpm exec tsc --noEmit

# Build for production
pnpm build

# Preview production build locally
pnpm start
```

## Tool #1: Master Data Cleaner

### What It Does

The Master Data Cleaner ingests messy data exports from Sales, Production, and Material systems, along with Buyer Aliases, and produces a unified, deduplicated master dataset with:

- **Style Resolution:** Groups related style records (e.g., ST-1024 family) under a single canonical style ID, with cross-reference mapping and confidence scores.
- **Customer Resolution:** Matches customer names across data sources, normalizes them, and resolves to master customer IDs.
- **Material Matching:** Links materials to their sources and assigns confidence scores.
- **Buyer PO Keying:** Normalizes purchase order references for reliable join operations.
- **Data Quality Review:** Flagged records (low confidence, conflicts, anomalies) appear in a Review Queue for human validation before inclusion.
- **Audit Trail:** Full lineage tracking—every output row shows where it came from and what rules were applied.

### How to Use

1. **Prepare CSVs:**
   - `sales.csv` – Sales order data (customer, style, quantity, price, date)
   - `production.csv` – Production records
   - `material.csv` – Material/SKU data
   - `aliases.csv` – Buyer alias mappings (optional)

2. **Upload:**
   - Navigate to **Master Data Cleaner** on the home page.
   - Click the upload zone and select your four CSVs.
   - Review the preview of detected columns and mappings.

3. **Process:**
   - Click **Process** to run the pipeline.
   - Processing includes normalization, matching, deduplication, and review queue population.

4. **Review Results:**
   - **Crosswalk Tab:** Canonical master records and their row mappings. Filter by style ID (e.g., `1024`) to see all records rolled up to a single master.
   - **Review Queue Tab:** Records flagged for human review (low confidence, conflicts). Validate and approve or reject each row.
   - **Data Quality Tab:** Summary stats—confidence distribution, match rates, error counts.

5. **Download Output:**
   - Click **Download ZIP** to get the complete output bundle containing:
     - `master-customers.csv` – Canonical customer master
     - `master-styles.csv` – Canonical style master with confidence scores
     - `master-materials.csv` – Canonical material master
     - `crosswalk.csv` – Full row mapping (source row → master IDs + confidence)
     - `review-queue.csv` – Flagged records awaiting validation
     - `pipeline-log.json` – Complete audit trail (rules applied, intermediate states, diagnostics)

### Demo

To see the tool in action:

- **Crosswalk Tab:** Filter the Crosswalk by style ID `1024` to observe all messy variants of that style (e.g., "ST-1024", "st-1024", "Style 1024") collapsed into a single canonical style ID with lineage.
- **Review Queue Tab:** Browse records that failed high-confidence matching (e.g., a customer name with a typo or a material missing from the master). These rows are highlighted and explain why they need review.

## Deployment

### Local Docker Build

```bash
# Build the image
docker build -t png-tool-host .

# Run the container
docker run --rm -p 3000:3000 png-tool-host
# Open http://localhost:3000
```

The container runs the Next.js standalone server on port 3000. No environment variables are required (no database, no auth).

### Railway Deployment

1. **Connect Your Repository:**
   - Push this branch to GitHub.
   - In Railway, create a new project and link your repo.

2. **Auto-Detection:**
   - Railway automatically detects the `Dockerfile` and uses it.
   - Build command: Docker build (auto)
   - Start command: The `Dockerfile` CMD (`node server.js`) runs automatically.

3. **Port & Env:**
   - Railway exposes the app on `$PORT` (default 3000). The Dockerfile exposes port 3000.
   - No environment variables need to be set (the app has no secrets or database).
   - The `.dockerignore` excludes build artifacts and source control, keeping the image lean.

4. **Health Check:**
   - The app is ready when it starts logging "Ready in X ms" (Next.js standard).
   - Visit the Railway-provided URL to confirm the home page and tools load.

## Project Structure

```
src/
├── app/
│   ├── (host)/               # Root layout, home page (tool registry)
│   └── (tools)/              
│       └── master-data/      # Master Data Cleaner UI
├── server/
│   ├── tools/
│   │   └── master-data/      # Pipeline implementation (resolvers, matching, ZIP output)
│   └── api/                  # tRPC router
├── components/
│   ├── master-data/          # Tool-specific UI (upload, tabs, review)
│   ├── ui/                   # Radix + Tailwind components
│   └── shared/               # Reusable components (page header, etc.)
├── lib/
│   ├── csv-export.ts         # CSV serialization
│   └── zip-export.ts         # ZIP bundling
└── trpc/                     # tRPC client & server setup
```

## Testing

The project includes unit tests for core pipeline logic:

```bash
pnpm test                    # Run all tests once
pnpm test:watch             # Watch mode
```

Tests cover CSV normalization, customer/style/material matching, deduplication, confidence scoring, and review queue population.

## Scripts

| Command | Purpose |
| --- | --- |
| `pnpm dev` | Start dev server with Turbo (hot reload) |
| `pnpm build` | Optimize and compile for production |
| `pnpm preview` | Build and serve locally |
| `pnpm start` | Serve a pre-built app |
| `pnpm test` | Run test suite once |
| `pnpm test:watch` | Run tests in watch mode |
| `pnpm lint` | Check for linting errors |
| `pnpm lint:fix` | Auto-fix linting issues |
| `pnpm format:check` | Check code formatting |
| `pnpm format:write` | Auto-format code |
| `pnpm check` | Lint + TypeScript check |
| `pnpm geo:build` | Extract wage zones + build GeoJSON artifacts |

## No Database, No Auth

This tool host is **read-only** and **stateless**:

- All processing happens in-memory during the API call.
- Inputs (CSVs) are streamed from the client and not persisted.
- Outputs (results, ZIP) are generated on-demand and sent to the client for download.
- No credentials, secrets, or database credentials are stored in code or `.env`.

## Tool #2: Geo Wage Map

### What It Does

The Geo Wage Map visualises Vietnam's statutory minimum-wage zones at commune level, derived from **NĐ 293/2025/NĐ-CP**. The decree's annex maps communes to wage zones (1–4); the body defines the VND/month rate for each zone. The tool overlays these rates on a choropleth map so you can instantly see which labour-cost tier applies to any commune.

### Data Sources

- **Decree:** NĐ 293/2025/NĐ-CP — annex (commune → zone) + body text (zone → wage rate)
- **Boundary GeoJSON:** commune-level administrative boundaries for Vietnam

### Running the App

The committed `public/geo/*` files are ready to use — no build step is needed for a clean demo:

```bash
pnpm dev    # serves the map at http://localhost:3000/geo-map
```

### Regenerating Build Artifacts (optional)

If you need to re-extract wage data or update boundaries, run:

```bash
pnpm geo:build
```

This runs two scripts in sequence:

1. `scripts/geo-map/extract-wage-zones.ts` — parses the decree and emits `data/geo/wage_zones.json`
2. `scripts/geo-map/build.ts` — joins wage zones to commune boundaries and writes `public/geo/communes.geojson` + `public/geo/match-report.json`

The committed outputs reflect a build over 3 321 commune features (exact: 1 629, residual: 1 692, unmatched: 0). Every commune receives a zone, so `unmatched` is always 0.

### Performance Notes

- **Geometry simplification:** turf tolerance `0.002` at build time; degenerate rings are kept unsimplified. The output `communes.geojson` is ~4.2 MB.
- **Serving:** The GeoJSON is a single `FeatureCollection` served as a static, gzipped asset by Next.js.
- **Rendering:** Drawn on a Leaflet canvas layer (`preferCanvas: true`) for smooth performance at 3 000+ features.

### Matching & Wage Zone Assumptions

- Matching is **province-scoped**; commune names that repeat across provinces never match globally.
- Two-pass name matching: (1) a diacritic-preserving exact match with Vietnamese **tone-mark placement canonicalised** (so orthographic variants like `Hòa`/`Hoà` unify while `Đồng`≠`Đông` and `Thọ`≠`Tho` stay distinct); (2) a consumption-guarded diacritic-stripped fallback that only fires on decree entries not already claimed by an exact match (recovers OCR tone-drops like decree `Tự Lan` → `Tự Lạn` without mis-merging genuinely different communes such as `Mỹ Thọ` vs `Mỹ Tho`).
- No fuzzy/edit-distance matching: an accuracy audit found phonetic near-matches were uniformly false positives, so the fuzzy tier was removed.
- Communes not found by either pass fall back to the **lowest-wage zone present in their province** (`residual`).

---

## License

Private / Internal Use
