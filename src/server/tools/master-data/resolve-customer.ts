import { normalizeText } from "./normalize";
import type { EntityMatch, MasterCustomerRow } from "./types";

export type AliasRow = { canonical_customer: string; alias: string };

export function buildCustomerResolver(aliasRows: AliasRow[]) {
  const canonicals = [...new Set(aliasRows.map((a) => a.canonical_customer.trim()))].sort(
    (a, b) => a.localeCompare(b),
  );
  const idByCanonical = new Map<string, string>();
  const master: MasterCustomerRow[] = canonicals.map((c, i) => {
    const master_id = `CUST-${String(i + 1).padStart(4, "0")}`;
    idByCanonical.set(c, master_id);
    return { master_id, canonical_customer: c };
  });

  const exact = new Map<string, string>();   // raw alias -> canonical (case-sensitive)
  const norm = new Map<string, string>();     // normalized alias -> canonical
  for (const { canonical_customer, alias } of aliasRows) {
    const c = canonical_customer.trim();
    exact.set(alias, c);
    norm.set(normalizeText(alias), c);
    norm.set(normalizeText(c), c); // canonical itself is matchable
  }

  function resolve(raw: string): EntityMatch {
    if (raw != null && exact.has(raw)) {
      const c = exact.get(raw)!;
      return { canonical: c, masterId: idByCanonical.get(c) ?? null, rule: "exact_alias", confidence: 1 };
    }
    const key = normalizeText(raw);
    if (norm.has(key)) {
      const c = norm.get(key)!;
      return { canonical: c, masterId: idByCanonical.get(c) ?? null, rule: "normalized_code", confidence: 0.95 };
    }
    return { canonical: null, masterId: null, rule: "unmatched", confidence: 0 };
  }

  return { master, resolve };
}
