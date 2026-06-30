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
    const zone = ZONES[i];
    if (zone && present.includes(zone)) return zone;
  }
  return null;
}
