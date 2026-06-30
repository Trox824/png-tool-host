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
  // Warn about any missing zones
  for (const zone of ["I", "II", "III", "IV"] as Zone[]) {
    if (rates[zone] === undefined) {
      console.warn(`parseBodyRates: no rate found for Vùng ${zone}`);
    }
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
        .split(/[,;]|\s+và\s+/)
        .map((n) => n.replace(/\s+/g, " ").trim())
        .filter((n) => n.length > 0 && !/^và$/i.test(n));
      // Only create zone key if we have names
      if (names.length > 0) {
        if (!out[provinceKey]) out[provinceKey] = {};
        out[provinceKey][zone] = (out[provinceKey][zone] ?? []).concat(names);
      }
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
