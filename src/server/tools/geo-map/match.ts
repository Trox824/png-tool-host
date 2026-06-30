import type { Zone, WageZones, CommuneFile, CommuneMatch } from "./types";
import { ZONES, residualZone } from "./types";
import { normalizeName } from "./normalize-name";

export const FUZZY_THRESHOLD = 0.86;

function levenshtein(a: string, b: string): number {
  const m = a.length, n = b.length;
  if (!m) return n; if (!n) return m;
  const d = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    let prev = d[0]!; d[0] = i;
    for (let j = 1; j <= n; j++) {
      const tmp = d[j]!;
      const aChar = a[i - 1]!;
      const bChar = b[j - 1]!;
      d[j] = Math.min(d[j]! + 1, d[j - 1]! + 1, prev + (aChar === bChar ? 0 : 1));
      prev = tmp;
    }
  }
  return d[n]!;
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
