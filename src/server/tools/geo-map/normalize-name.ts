const PREFIXES = [
  "thanh pho truc thuoc trung uong",
  "thanh pho",
  "thi tran",
  "thi xa",
  "tinh",
  "tp",
  "quan",
  "huyen",
  "phuong",
  "xa",
];

export function normalizeName(input: string): string {
  let s = (input ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "") // strip combining diacritics
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ") // punctuation -> space
    .replace(/\s+/g, " ")
    .trim();

  for (const p of PREFIXES) {
    if (s === p) break;
    if (s.startsWith(p + " ")) {
      s = s.slice(p.length + 1);
      break;
    }
  }
  return s.replace(/\s+/g, " ").trim();
}
