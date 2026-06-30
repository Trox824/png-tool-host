import type { EntityMatch, MasterStyleRow } from "./types";

export function normalizeStyle(raw: string | null | undefined): string | null {
  if (raw == null || raw.trim() === "") return null;
  const upper = raw.toUpperCase().replace(/\s+/g, " ").trim();
  const stripped = upper.replace(/[\s\-_.]/g, "");

  // DCT-4420 family: detect the T4420 / 4420 core regardless of prefix.
  if (stripped.endsWith("T4420") || /^DCT4420$/.test(stripped) || /DC?T?4420$/.test(stripped)) {
    if (stripped.includes("4420")) return "DCT-4420";
  }

  // Generic: alpha prefix + numeric suffix, STYLE -> ST.
  const m = /^([A-Z]+?)0*(\d{3,})$/.exec(stripped) ?? /^([A-Z]+)(\d{3,})$/.exec(stripped);
  if (!m) return null; // bare number (no alpha prefix) never becomes a style
  let prefix = m[1];
  const num = m[2];
  if (prefix === "STYLE") prefix = "ST";
  return `${prefix}-${num}`;
}

export function buildStyleResolver(rawStyles: (string | null | undefined)[]) {
  const canonicals = [...new Set(rawStyles.map(normalizeStyle).filter((s): s is string => !!s))]
    .sort((a, b) => a.localeCompare(b));
  const idByCanonical = new Map<string, string>();
  const master: MasterStyleRow[] = canonicals.map((c, i) => {
    const master_id = `STYLE-${String(i + 1).padStart(4, "0")}`;
    idByCanonical.set(c, master_id);
    return { master_id, canonical_style: c };
  });

  function resolve(raw: string): EntityMatch {
    const canonical = normalizeStyle(raw);
    if (canonical && idByCanonical.has(canonical)) {
      return { canonical, masterId: idByCanonical.get(canonical)!, rule: "normalized_code", confidence: 0.95 };
    }
    return { canonical: null, masterId: null, rule: "unmatched", confidence: 0 };
  }

  return { master, resolve };
}
