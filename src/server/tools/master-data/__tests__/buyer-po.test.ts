import { describe, it, expect } from "vitest";
import { parseBuyerPo, PO_PREFIX_TO_CUSTOMER } from "~/server/tools/master-data/buyer-po";

describe("parseBuyerPo", () => {
  it("normalizes case/sep/space and extracts prefix + order key", () => {
    for (const raw of [" TAR-450010", "tar450010", "TAR450010 ", "Tar-450010"]) {
      const p = parseBuyerPo(raw);
      expect(p.prefix).toBe("TAR");
      expect(p.orderKey).toBe("450010");
      expect(p.customer).toBe("Target");
    }
  });
  it("maps every known prefix to a customer", () => {
    expect(PO_PREFIX_TO_CUSTOMER).toMatchObject({
      WAL: "Walmart", COS: "Costco", DEC: "Decathlon", NEW: "New Era", MLB: "MLB", TAR: "Target",
    });
  });
  it("blank PO -> all null", () => {
    const p = parseBuyerPo("");
    expect(p.orderKey).toBeNull();
    expect(p.customer).toBeNull();
  });
});
