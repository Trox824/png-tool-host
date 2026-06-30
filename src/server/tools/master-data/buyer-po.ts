export const PO_PREFIX_TO_CUSTOMER: Record<string, string> = {
  WAL: "Walmart", COS: "Costco", DEC: "Decathlon",
  NEW: "New Era", MLB: "MLB", TAR: "Target",
};

export type BuyerPo = {
  raw: string;
  normalized: string | null;
  prefix: string | null;
  orderKey: string | null;
  customer: string | null;
};

export function parseBuyerPo(raw: string | null | undefined): BuyerPo {
  const original = raw ?? "";
  if (original.trim() === "") {
    return { raw: original, normalized: null, prefix: null, orderKey: null, customer: null };
  }
  const normalized = original.toUpperCase().replace(/[\s\-]/g, "");
  const m = normalized.match(/^([A-Z]{3})(\d{6})$/);
  if (!m) return { raw: original, normalized, prefix: null, orderKey: null, customer: null };
  const prefix = m[1];
  return {
    raw: original,
    normalized,
    prefix,
    orderKey: m[2],
    customer: PO_PREFIX_TO_CUSTOMER[prefix] ?? null,
  };
}
