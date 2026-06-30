import { writeFile, mkdir } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { extractPdfText, ANNEX_PDF, BODY_PDF } from "./extract-pdf-text";
import { extractWageZones } from "../../src/server/tools/geo-map/extract-wage";
import { WageZonesSchema } from "../../src/server/tools/geo-map/types";

async function main() {
  const [annex, body] = await Promise.all([extractPdfText(ANNEX_PDF), extractPdfText(BODY_PDF)]);
  const wz = WageZonesSchema.parse(extractWageZones(annex, body));
  const provinceCount = Object.keys(wz.provinces).length;
  if (provinceCount < 30) throw new Error(`Expected ~34 provinces, got ${provinceCount}`);
  const out = resolve(process.cwd(), "data/geo/wage_zones.json");
  await mkdir(dirname(out), { recursive: true });
  await writeFile(out, JSON.stringify(wz, null, 2) + "\n", "utf8");
  console.log(`Wrote ${out}: ${provinceCount} provinces, rates`, wz.rates);
}
main().catch((e) => { console.error(e); process.exit(1); });
