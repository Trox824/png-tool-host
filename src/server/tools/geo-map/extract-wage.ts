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

// Pattern for unit-word phrases: "các phường", "xã", "thị trấn", "đặc khu",
// and combinations separated by commas.
const UNIT_PHRASE =
  "(?:các\\s+)?(?:phường|xã|thị\\s+trấn|đặc\\s+khu)(?:\\s*,\\s*(?:phường|xã|thị\\s+trấn|đặc\\s+khu))*";
// "và [các] UNIT " in the middle of a commune list → replace with "và "
const AND_UNIT_RE = new RegExp(`\\s+và\\s+${UNIT_PHRASE}\\s+`, "gi");
// Leading unit block at the start of a zone's commune content → strip it
const LEADING_UNIT_RE = new RegExp(`^${UNIT_PHRASE}\\s+`, "i");

/** Parse raw zone content into a list of commune display names. */
function parseCommunes(content: string): string[] {
  // Residual entries ("gồm các xã, phường còn lại") → no explicit commune list
  if (/còn lại/i.test(content)) return [];

  // I1 fix: split by semicolons first, since the decree uses ";" to separate
  // sub-lists with their own unit-phrase headers (e.g. "Nhị Chiểu; các xã An Hưng, ...").
  // For each segment independently strip "và [các] UNIT" and the leading unit phrase,
  // then re-join with a comma before the normal comma/và split.
  const segments = content.split(/\s*;\s*/).map(seg =>
    seg
      .replace(AND_UNIT_RE, " và ")
      .replace(LEADING_UNIT_RE, ""),
  );

  // Strip trailing period and any orphan page-number digit(s) left by PDF extraction.
  let s = segments.join(", ");
  s = s.replace(/\.\s*\d*\s*$/, "").trim();

  return s
    .split(/\s*,\s*|\s+và\s+/)
    .map(n => {
      // I3 fix: strip leading standalone digit (page-number artifact before a name).
      // e.g. "1 Bảo Lộc" → "Bảo Lộc". Only strip when the digit is followed by
      // a non-digit character (so "Tân Phước 1" trailing digits are untouched).
      n = n.replace(/^\d+\s+(?=\D)/, "");
      // I3 fix: strip mid-word standalone digit surrounded by spaces and followed by
      // non-whitespace. e.g. "Nhơn 8 Trạch" → "Nhơn Trạch", "Hợp 4 Tiến" → "Hợp Tiến".
      n = n.replace(/\s+\d+\s+(?=\S)/g, " ");
      return n.replace(/\s+/g, " ").trim();
    })
    .filter(
      n =>
        n.length > 0 &&
        !/^(?:và|các|phường|xã|thị trấn|đặc khu)$/i.test(n),
    );
}

/**
 * Parse the annex text into a map of province → zone → commune names.
 *
 * Works for both:
 *  - Multi-line text (unit-test fixtures with explicit line breaks).
 *  - Flat single-line text produced by `unpdf` with mergePages:true.
 *
 * Algorithm:
 *  1. Split the whole text into per-province chunks using a lookahead on the
 *     numbered province header ("N. Thành phố/Tỉnh NAME").
 *  2. Within each chunk, extract the province name (text before the first
 *     zone header "- Vùng X, gồm").
 *  3. Split the chunk by the zone header pattern (capture group keeps the
 *     zone letter in the result array), giving alternating [content, zoneId,
 *     content, zoneId, …] slices.
 *  4. Parse each zone's commune content with parseCommunes().
 *  5. Post-filter: remove any commune name whose normalized form matches a
 *     DIFFERENT province key — this eliminates province-name artifacts from
 *     PDF column-merge (e.g. "Tuyên Quang" ending up in Lâm Đồng zone II).
 */
export function parseAnnex(annexText: string): Record<string, Partial<Record<Zone, string[]>>> {
  const out: Record<string, Partial<Record<Zone, string[]>>> = {};

  // Split into per-province chunks (lookahead preserves the province header in each chunk)
  const chunks = annexText.split(/(?=\d{1,2}\.\s+(?:Thành phố|Tỉnh)\s+)/);

  // M1 fix: make leading dash optional so a dashless "Vùng I, gồm" header is not dropped.
  const ZONE_SPLIT_RE = /-?\s*Vùng\s+(IV|III|II|I)\s*,\s*gồm\s+/;

  for (const chunk of chunks) {
    // Extract province name: from after "N. Thành phố/Tỉnh " up to the first zone header.
    // Also updated lookahead to tolerate dashless zone headers (M1).
    const provMatch = chunk.match(
      /^\d{1,2}\.\s+(?:Thành phố|Tỉnh)\s+([\s\S]+?)(?=\s*-?\s*Vùng\s+(?:IV|III|II|I)\s*,)/,
    );
    if (!provMatch) continue;
    const provKey = normalizeName(provMatch[1].replace(/\s+/g, " ").trim());

    // Split chunk by zone headers.
    // With a capture group in the split regex, JavaScript gives:
    //   [beforeFirst, zoneId1, content1, zoneId2, content2, …]
    // So: even indices (0, 2, 4, …) = text fragments; odd indices (1, 3, …) = zone IDs
    const parts = chunk.split(ZONE_SPLIT_RE);

    // parts[0] is the province header (preamble); zones start at parts[1] (ID) + parts[2] (content)
    for (let i = 1; i < parts.length - 1; i += 2) {
      const zone = ZONE_WORDS[parts[i]];
      if (!zone) continue;

      const content = (parts[i + 1] ?? "").trim();
      const names = parseCommunes(content);

      if (names.length > 0) {
        if (!out[provKey]) out[provKey] = {};
        out[provKey][zone] = (out[provKey][zone] ?? []).concat(names);
      }
    }
  }

  // I2 / post-C1 fix: remove commune entries whose normalized name exactly matches a
  // DIFFERENT province key. This eliminates PDF-artifact province names appearing as
  // communes (e.g. "Tuyên Quang" appended to Lâm Đồng zone II via column-merge).
  // Communes whose name matches their OWN province (e.g. a ward named after its province)
  // are kept by the `cn === provKey` exception.
  const provinceKeys = new Set(Object.keys(out));
  for (const [provKey, zones] of Object.entries(out)) {
    for (const zone of Object.keys(zones) as Zone[]) {
      const communes = zones[zone];
      if (!communes) continue;
      const filtered = communes.filter(c => {
        const cn = normalizeName(c);
        return cn === provKey || !provinceKeys.has(cn);
      });
      if (filtered.length === 0) {
        delete zones[zone];
      } else {
        zones[zone] = filtered;
      }
    }
  }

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
