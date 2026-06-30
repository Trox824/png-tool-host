import Papa from "papaparse";
import type { RawRows, SourceSystem } from "./types";

export function parseCsv(text: string): RawRows {
  const out = Papa.parse<Record<string, string>>(text, {
    header: true,
    skipEmptyLines: "greedy",
    transform: (v) => (typeof v === "string" ? v.trim() : v),
    transformHeader: (h) => h.trim(),
  });
  return (out.data ?? []).filter((r) => Object.values(r).some((v) => v !== ""));
}

export function detectRole(headers: string[]): SourceSystem | "aliases" | null {
  const h = new Set(headers.map((x) => x.toLowerCase()));
  if (h.has("sales_order_no")) return "sales";
  if (h.has("prod_order_no")) return "production";
  if (h.has("material_po_no")) return "material";
  if (h.has("canonical_customer") && h.has("alias")) return "aliases";
  return null;
}
