import type { NormalizedDate } from "./types";

const blank = (s: string | null | undefined) => s == null || s.trim() === "";

export function normalizeText(raw: string | null | undefined): string {
  if (raw == null) return "";
  return raw
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d").replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeQuantity(raw: string | null | undefined): number | null {
  if (blank(raw)) return null;
  const cleaned = raw!.trim().replace(/,/g, "").replace(/pcs/gi, "").trim();
  const n = Number(cleaned);
  return Number.isFinite(n) ? Math.round(n) : null;
}

export function normalizePrice(raw: string | null | undefined): number | null {
  if (blank(raw)) return null;
  let s = raw!.trim();
  if (s.includes(",") && !s.includes(".")) {
    const [, frac] = s.split(",");
    s = frac?.length === 2 ? s.replace(",", ".") : s.replace(/,/g, "");
  } else {
    s = s.replace(/,/g, "");
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export function normalizeCurrency(raw: string | null | undefined): string | null {
  if (blank(raw)) return null;
  return raw!.trim().toUpperCase();
}

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
};
const iso = (y: number, m: number, d: number) =>
  `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
const valid = (y: number, m: number, d: number) => m >= 1 && m <= 12 && d >= 1 && d <= 31;

export function normalizeDate(
  raw: string | null | undefined,
  monthFirstDefault = false,
): NormalizedDate {
  if (blank(raw)) return { iso: null, ambiguous: false, invalid: false };
  const s = raw!.trim();
  let m: RegExpMatchArray | null;

  if ((m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(s))) {
    const [y, mo, d] = [+(m[1] ?? "0"), +(m[2] ?? "0"), +(m[3] ?? "0")];
    return valid(y, mo, d) ? { iso: iso(y, mo, d), ambiguous: false, invalid: false }
                           : { iso: null, ambiguous: false, invalid: true };
  }
  if ((m = /^(\d{1,2})-([A-Za-z]{3})-(\d{2})$/.exec(s))) {
    const mo = MONTHS[(m[2] ?? "").toLowerCase()];
    if (!mo) return { iso: null, ambiguous: false, invalid: true };
    return { iso: iso(2000 + +(m[3] ?? "0"), mo, +(m[1] ?? "0")), ambiguous: false, invalid: false };
  }
  if ((m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s))) {
    const a = +(m[1] ?? "0"), b = +(m[2] ?? "0"), y = +(m[3] ?? "0");
    if (a > 12 && b <= 12) return { iso: iso(y, b, a), ambiguous: false, invalid: false }; // D/M
    if (b > 12 && a <= 12) return { iso: iso(y, a, b), ambiguous: false, invalid: false }; // M/D
    if (a <= 12 && b <= 12) {
      const [mo, d] = monthFirstDefault ? [a, b] : [b, a];
      return { iso: iso(y, mo, d), ambiguous: true, invalid: false };
    }
    return { iso: null, ambiguous: false, invalid: true };
  }
  return { iso: null, ambiguous: false, invalid: true };
}

export function normalizeStatus(raw: string | null | undefined): string | null {
  if (blank(raw)) return null;
  return raw!.trim().replace(/\s+/g, " ").toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function normalizeLine(raw: string | null | undefined): string | null {
  if (blank(raw)) return null;
  const m = /(\d+)/.exec(raw!.trim());
  return m ? `L${m[1] ?? ""}` : raw!.trim();
}

export function normalizeUom(raw: string | null | undefined): string | null {
  if (blank(raw)) return null;
  const t = normalizeText(raw);
  if (["met", "meter", "m"].includes(t)) return "m";
  return t;
}
