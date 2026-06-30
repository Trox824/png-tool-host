import { describe, it, expect } from "vitest";
import { extractPdfText, ANNEX_PDF, BODY_PDF } from "../extract-pdf-text";

describe("extractPdfText (integration against real decree PDFs)", () => {
  it("extracts the annex text layer with Vietnamese diacritics", async () => {
    const text = await extractPdfText(ANNEX_PDF);
    expect(text.length).toBeGreaterThan(5000);
    expect(text).toContain("Thành phố Hà Nội");
    expect(text).toContain("Vùng I");
  }, 30000);

  it("extracts the body text layer with the rate numbers", async () => {
    const text = await extractPdfText(BODY_PDF);
    expect(text).toContain("5.310.000");
  }, 30000);
});
