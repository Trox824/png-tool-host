import { readFile, writeFile, mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { loadCommuneFiles } from "./load-communes";
import { WageZonesSchema } from "../../src/server/tools/geo-map/types";
import { matchAll } from "../../src/server/tools/geo-map/match";
import { enrichCommunes } from "../../src/server/tools/geo-map/enrich";
import { simplifyFeature } from "../../src/server/tools/geo-map/simplify";
import { buildMatchReport } from "../../src/server/tools/geo-map/report";
import type { CommuneFeature } from "../../src/server/tools/geo-map/enrich";

// Use a slightly higher tolerance than DEFAULT_TOLERANCE (0.001) to keep output under 5 MB.
// Rings that collapse below 4 points during simplification are kept unsimplified.
const TOLERANCE = 0.002;

function trySimplify(f: CommuneFeature, tolerance: number): CommuneFeature {
  try {
    return simplifyFeature(f, tolerance);
  } catch {
    // Degenerate rings (near-point polygons) collapse below the 4-point minimum after
    // simplification — return the original feature rather than dropping it.
    return f;
  }
}

async function main() {
  const root = process.cwd();
  const wage = WageZonesSchema.parse(JSON.parse(await readFile(resolve(root, "data/geo/wage_zones.json"), "utf8")));
  const files = await loadCommuneFiles();
  const matches = matchAll(files, wage);
  const features = enrichCommunes(files, matches).map((f) => trySimplify(f, TOLERANCE));
  const fc = { type: "FeatureCollection", features };

  await mkdir(resolve(root, "public/geo"), { recursive: true });
  await writeFile(resolve(root, "public/geo/communes.geojson"), JSON.stringify(fc), "utf8");

  const report = buildMatchReport(files, matches, [
    "Names lower-cased, diacritics removed (đ→d), admin prefixes (Phường/Xã/...) stripped, whitespace collapsed.",
    "Matching is province-scoped; commune names that repeat across provinces never match globally.",
    "Communes not listed in the decree fall back to the lowest-wage zone present in their province.",
    `Geometry simplified with turf tolerance ${TOLERANCE}; degenerate rings kept unsimplified.`,
  ]);
  await writeFile(resolve(root, "public/geo/match-report.json"), JSON.stringify(report, null, 2), "utf8");

  console.log(`Wrote ${features.length} features; report:`, { total: report.total, byMethod: report.byMethod });
}
main().catch((e) => { console.error(e); process.exit(1); });
