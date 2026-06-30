import { readFile } from "node:fs/promises";
import { extractText, getDocumentProxy } from "unpdf";

export const DATA_DIR = "/Users/tuanhungnguyen/Desktop/png-test /png_geomap_test/data";
export const ANNEX_PDF = `${DATA_DIR}/ND293-2025-NDCP_annex.pdf`;
export const BODY_PDF = `${DATA_DIR}/ND293-2025-NDCP_body.pdf`;

const MIN_TEXT_CHARS = 200;

export async function ocrPdf(_pdfPath: string): Promise<string> {
  throw new Error(
    "OCR fallback not configured: install tesseract `vie` (pdftoppm -> tesseract) or wire a vision model. " +
      "Verified data has a full text layer, so this path should not be reached.",
  );
}

export async function extractPdfText(pdfPath: string): Promise<string> {
  const buf = await readFile(pdfPath);
  const pdf = await getDocumentProxy(new Uint8Array(buf));
  const { text } = await extractText(pdf, { mergePages: true });
  const merged = Array.isArray(text) ? text.join("\n") : text;
  if (merged.replace(/\s/g, "").length < MIN_TEXT_CHARS) {
    return ocrPdf(pdfPath);
  }
  return merged;
}
