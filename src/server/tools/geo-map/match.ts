import type { Zone, WageZones, CommuneFile, CommuneMatch } from "./types";
import { ZONES, residualZone } from "./types";
import { normalizeName, normalizeNameExact } from "./normalize-name";

export function matchProvince(file: CommuneFile, wage: WageZones): CommuneMatch[] {
  const provinceKey = normalizeName(file.provinceName);
  const zoneLists = wage.provinces[provinceKey] ?? {};
  const present = ZONES.filter((z) => (zoneLists[z]?.length ?? 0) > 0);

  // Two decree indices, both first-zone-wins by zone order I..IV:
  //
  //   exactIndex: diacritic-PRESERVING key (normalizeNameExact keeps tone +
  //     vowel-quality diacritics, canonicalising only tone-mark PLACEMENT so
  //     "Hòa" == "Hoà"). This is the primary match and keeps genuinely
  //     different communes distinct ("Đồng Tiến" III vs "Đông Tiến" II,
  //     "Thạnh An" II vs "Thanh An" I) — Bug 1 fix.
  //
  //   strippedIndex: diacritic-STRIPPED key -> list of decree entries. Used
  //     only as a fallback for wards with no exact hit, and only against decree
  //     entries NOT already consumed by an exact match. This tolerates OCR
  //     tone-drops in the decree (decree "Tự Lan" -> real ward "Tự Lạn") while
  //     still sending genuinely-different communes to residual: "Mỹ Thọ" finds
  //     its stripped twin "Mỹ Tho" already consumed by the real "Mỹ Tho" ward,
  //     so it falls through to residual.
  const exactIndex = new Map<string, Zone>();
  const strippedIndex = new Map<string, { exactKey: string; zone: Zone }[]>();
  for (const z of ZONES) {
    for (const raw of zoneLists[z] ?? []) {
      const ek = normalizeNameExact(raw);
      if (!exactIndex.has(ek)) exactIndex.set(ek, z);
      const sk = normalizeName(raw);
      const list = strippedIndex.get(sk) ?? [];
      list.push({ exactKey: ek, zone: z });
      strippedIndex.set(sk, list);
    }
  }
  const fallback = residualZone(present);

  // Precompute per-ward keys.
  const wards = file.wards.map((w) => ({
    w,
    exactKey: normalizeNameExact(w.name),
    strippedKey: normalizeName(w.name),
  }));

  // Pass 1: diacritic-exact matches; record which decree entries are consumed.
  const consumed = new Set<string>(); // consumed decree exact keys
  const result = new Map<string, CommuneMatch>();
  for (const { w, exactKey } of wards) {
    const zone = exactIndex.get(exactKey);
    if (zone) {
      consumed.add(exactKey);
      result.set(w.id, { provinceId: file.provinceId, communeId: w.id, zone, wageMonthly: wage.rates[zone], matchMethod: "exact", confidence: 1 });
    }
  }

  // Pass 2: stripped fallback against UNCONSUMED decree entries; then residual.
  // (No fuzzy tier — Bug 2 fix: every audited fuzzy match was a false positive.)
  for (const { w, exactKey, strippedKey } of wards) {
    if (result.has(w.id)) continue;
    const candidates = (strippedIndex.get(strippedKey) ?? []).filter((c) => !consumed.has(c.exactKey));
    const zones = new Set(candidates.map((c) => c.zone));
    if (zones.size === 1) {
      const zone = candidates[0]!.zone;
      consumed.add(candidates[0]!.exactKey);
      result.set(w.id, { provinceId: file.provinceId, communeId: w.id, zone, wageMonthly: wage.rates[zone], matchMethod: "exact", confidence: 1 });
      continue;
    }
    // ambiguous or no unconsumed candidate -> residual / unmatched
    void exactKey;
    if (fallback) {
      result.set(w.id, { provinceId: file.provinceId, communeId: w.id, zone: fallback, wageMonthly: wage.rates[fallback], matchMethod: "residual", confidence: 0.3 });
    } else {
      result.set(w.id, { provinceId: file.provinceId, communeId: w.id, zone: null, wageMonthly: null, matchMethod: "unmatched", confidence: 0 });
    }
  }

  return file.wards.map((w) => result.get(w.id)!);
}

export function matchAll(files: CommuneFile[], wage: WageZones): CommuneMatch[] {
  return files.flatMap((f) => matchProvince(f, wage));
}
