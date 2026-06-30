import type { CommuneMatch, CommuneFile } from "./types";

export interface MatchReport {
  total: number;
  byMethod: Record<string, number>;
  residual: number;
  unmatched: number;
  perProvince: Array<{ provinceId: string; province: string; total: number; matched: number; residual: number; rate: number }>;
  rules: string[];
}

export function buildMatchReport(files: CommuneFile[], matches: CommuneMatch[], rules: string[]): MatchReport {
  const byMethod: Record<string, number> = {};
  for (const m of matches) byMethod[m.matchMethod] = (byMethod[m.matchMethod] ?? 0) + 1;

  const provinceName = new Map(files.map((f) => [f.provinceId, f.provinceName]));
  const grouped = new Map<string, CommuneMatch[]>();
  for (const m of matches) {
    const arr = grouped.get(m.provinceId) ?? [];
    arr.push(m);
    grouped.set(m.provinceId, arr);
  }

  const perProvince = [...grouped.entries()].map(([provinceId, ms]) => {
    const total = ms.length;
    const matched = ms.filter((m) => m.matchMethod === "exact" || m.matchMethod === "fuzzy").length;
    const residual = ms.filter((m) => m.matchMethod === "residual").length;
    return { provinceId, province: provinceName.get(provinceId) ?? provinceId, total, matched, residual, rate: total ? matched / total : 0 };
  }).sort((a, b) => a.provinceId.localeCompare(b.provinceId));

  return {
    total: matches.length,
    byMethod,
    residual: byMethod.residual ?? 0,
    unmatched: byMethod.unmatched ?? 0,
    perProvince,
    rules,
  };
}
