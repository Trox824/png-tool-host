import type { EntityMatch, MasterMaterialRow } from "./types";

export function normalizeMaterialCode(raw: string | null | undefined): string | null {
  if (raw == null || raw.trim() === "") return null;
  const stripped = raw.toUpperCase().replace(/[\s\-_.]/g, "");
  const m = stripped.match(/^([A-Z]+)(\d+)$/);
  if (!m) return null;
  return `${m[1]}-${m[2]}`; // keep numeric token verbatim -> leading zeros preserved
}

export function buildMaterialResolver(rows: { code: string; desc: string }[]) {
  const descByCanonical = new Map<string, string>();
  for (const { code, desc } of rows) {
    const c = normalizeMaterialCode(code);
    if (c && !descByCanonical.has(c)) descByCanonical.set(c, desc?.trim() ?? "");
  }
  const canonicals = [...descByCanonical.keys()].sort((a, b) => a.localeCompare(b));
  const idByCanonical = new Map<string, string>();
  const master: MasterMaterialRow[] = canonicals.map((c, i) => {
    const master_id = `MAT-${String(i + 1).padStart(4, "0")}`;
    idByCanonical.set(c, master_id);
    return { master_id, canonical_code: c, material_desc: descByCanonical.get(c) ?? "" };
  });

  function resolve(raw: string): EntityMatch {
    const canonical = normalizeMaterialCode(raw);
    if (canonical && idByCanonical.has(canonical)) {
      return { canonical, masterId: idByCanonical.get(canonical)!, rule: "normalized_code", confidence: 0.95 };
    }
    return { canonical: null, masterId: null, rule: "unmatched", confidence: 0 };
  }

  return { master, resolve };
}
