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

// Vietnamese combining TONE marks (NFD code points): grave, acute, tilde,
// hook-above, dot-below. These vary in placement across orthographic
// conventions within a diphthong ("Hòa" vs "Hoà") but carry the SAME meaning.
const TONE_MARKS = new Set([0x0300, 0x0301, 0x0303, 0x0309, 0x0323]);
// Vowel base letters (lowercase, NFD base form).
const VOWELS = new Set(["a", "e", "i", "o", "u", "y"]);

/**
 * Canonicalise tone-mark POSITION within each vowel cluster.
 *
 * Vietnamese has two conventions for placing a syllable's tone mark inside a
 * diphthong (old: "hoà", new: "hòa"). Both are the same word. This function
 * defers each tone mark to the end of its vowel run, so the two spellings
 * collapse to one key — WITHOUT merging genuinely different syllables, because
 * a tone difference vs. NO tone ("Thạnh" vs "Thanh", "Mỹ Thọ" vs "Mỹ Tho")
 * and vowel-quality marks ("Đồng" ồ vs "Đông" ô, "Lăng" ă vs "Lang" a) are
 * preserved in place.
 *
 * Input must already be NFD + lowercased.
 */
function canonicalizeTonePlacement(s: string): string {
  const out: string[] = [];
  let pendingTone: string | null = null;
  for (const ch of s) {
    const cp = ch.codePointAt(0)!;
    if (TONE_MARKS.has(cp)) {
      // Hold the tone; emit it at the end of the current vowel run.
      pendingTone = ch;
      continue;
    }
    const isCombining = cp >= 0x0300 && cp <= 0x036f; // vowel-quality marks etc.
    if (isCombining) {
      out.push(ch); // keep in place (e.g. circumflex, breve, horn)
      continue;
    }
    if (VOWELS.has(ch)) {
      out.push(ch); // still inside a vowel run
      continue;
    }
    // Base char that ends the vowel run (consonant, space, digit, …)
    if (pendingTone) {
      out.push(pendingTone);
      pendingTone = null;
    }
    out.push(ch);
  }
  if (pendingTone) out.push(pendingTone);
  return out.join("");
}

/**
 * Normalise whitespace/casing/punctuation and strip administrative prefixes,
 * PRESERVING Vietnamese diacritics (tone + vowel quality) so that distinct
 * communes that merely strip to the same ASCII key stay distinct
 * ("Đồng Tiến" III vs "Đông Tiến" II, "Thạnh An" II vs "Thanh An" I,
 *  "Mỹ Thọ" vs "Mỹ Tho"). Tone-mark PLACEMENT within a diphthong is
 * canonicalised so cross-source spelling conventions still match
 * ("Hòa" == "Hoà").
 */
export function normalizeNameExact(input: string): string {
  // NFD so combining marks are separate code points, then lowercase.
  let s = (input ?? "").normalize("NFD").toLowerCase();
  // Map đ -> d (đ has no canonical decomposition).
  s = s.replace(/đ/g, "d");
  // Punctuation -> space, but KEEP letters (\p{L}), combining marks (\p{M}),
  // numbers (\p{N}) and whitespace. (A naive [^a-z0-9\s] would eat NFD marks.)
  s = s
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  // Canonicalise tone-mark placement within vowel clusters.
  s = canonicalizeTonePlacement(s);

  // Strip admin prefixes. Detect using the diacritic-stripped ASCII form, but
  // drop whole WORDS from `s` (offsets differ between the ASCII form and the
  // diacritic-bearing form, so slicing by character length would be wrong).
  const sStripped = s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d");
  for (const p of PREFIXES) {
    if (sStripped === p) break;
    if (sStripped.startsWith(p + " ")) {
      const nWords = p.split(" ").length;
      s = s.split(" ").slice(nWords).join(" ");
      break;
    }
  }

  // NFC so equal strings are byte-identical regardless of source encoding.
  return s.normalize("NFC").replace(/\s+/g, " ").trim();
}
