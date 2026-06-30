import type { Zone, WageZones, CommuneFile, CommuneMatch } from "./types";
import { ZONES, residualZone } from "./types";
import { normalizeName, normalizeNameExact } from "./normalize-name";

export function matchProvince(file: CommuneFile, wage: WageZones): CommuneMatch[] {
  const provinceKey = normalizeName(file.provinceName);
  const zoneLists = wage.provinces[provinceKey] ?? {};
  const present = ZONES.filter((z) => (zoneLists[z]?.length ?? 0) > 0);

  // Build a diacritic-PRESERVING index: commune-name-key -> zone (first wins by
  // zone order I..IV). normalizeNameExact keeps tone + vowel-quality diacritics
  // (canonicalising only tone-mark PLACEMENT within a diphthong), so two
  // different communes that strip to the same ASCII key but differ in
  // diacritics/zone no longer shadow each other (Bug 1 fix):
  //   "Đồng Tiến" (III) vs "Đông Tiến" (II), "Thạnh An" (II) vs "Thanh An" (I).
  // A commune absent from the decree whose stripped key only collides with a
  // different real place ("Mỹ Thọ" vs decree "Mỹ Tho") gets no exact hit and
  // falls through to residual.
  const index = new Map<string, Zone>();
  for (const z of ZONES) {
    for (const raw of zoneLists[z] ?? []) {
      const k = normalizeNameExact(raw);
      if (!index.has(k)) index.set(k, z);
    }
  }
  const fallback = residualZone(present);

  return file.wards.map((w): CommuneMatch => {
    const key = normalizeNameExact(w.name);
    const exact = index.get(key);
    if (exact) {
      return { provinceId: file.provinceId, communeId: w.id, zone: exact, wageMonthly: wage.rates[exact], matchMethod: "exact", confidence: 1 };
    }
    // No fuzzy tier (Bug 2 fix): every fuzzy match in the audit was a false
    // positive pairing a commune with a DIFFERENT real place. Unmatched names
    // resolve to the province's residual (lowest present) zone.
    if (fallback) {
      return { provinceId: file.provinceId, communeId: w.id, zone: fallback, wageMonthly: wage.rates[fallback], matchMethod: "residual", confidence: 0.3 };
    }
    return { provinceId: file.provinceId, communeId: w.id, zone: null, wageMonthly: null, matchMethod: "unmatched", confidence: 0 };
  });
}

export function matchAll(files: CommuneFile[], wage: WageZones): CommuneMatch[] {
  return files.flatMap((f) => matchProvince(f, wage));
}
