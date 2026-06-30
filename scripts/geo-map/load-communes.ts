import { readdir, readFile } from "node:fs/promises";
import { DATA_DIR } from "./extract-pdf-text";
import type { CommuneFile, CommuneRaw } from "../../src/server/tools/geo-map/types";

export const COMMUNES_DIR = `${DATA_DIR}/communes`;

/**
 * Each ward's `polygons` field in the raw JSON is stored as [shape][point][coord] (3-D),
 * i.e. an array of rings where each ring is an array of [lon,lat] pairs.
 * GeoJSON MultiPolygon.coordinates requires [polygon][ring][point][coord] (4-D).
 * We wrap each ring as a single-ring polygon: ring → [ring].
 */
function normalizePolygons(raw: unknown): CommuneRaw {
  const w = raw as any;
  const normalized = {
    ...w,
    polygons: w.polygons.map((ring: number[][]): number[][][] => [ring]),
  } as CommuneRaw;
  return normalized;
}

export async function loadCommuneFiles(): Promise<CommuneFile[]> {
  const names = (await readdir(COMMUNES_DIR)).filter((n) => n.endsWith(".json"));
  const files = await Promise.all(
    names.map(async (n) => {
      const raw = JSON.parse(await readFile(`${COMMUNES_DIR}/${n}`, "utf8")) as {
        provinceId: string;
        provinceName: string;
        wards: unknown[];
      };
      return {
        provinceId: raw.provinceId,
        provinceName: raw.provinceName,
        wards: raw.wards.map(normalizePolygons),
      } as CommuneFile;
    }),
  );
  return files;
}
