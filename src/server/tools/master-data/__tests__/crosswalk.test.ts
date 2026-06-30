import { describe, it, expect } from "vitest";
import { combineCustomer, needsReview, REVIEW_THRESHOLD } from "~/server/tools/master-data/crosswalk";
import type { EntityMatch } from "~/server/tools/master-data/types";
import { parseBuyerPo } from "~/server/tools/master-data/buyer-po";

const idMap = new Map([["Walmart", "CUST-0004"], ["Costco", "CUST-0001"]]);
const wal: EntityMatch = { canonical: "Walmart", masterId: "CUST-0004", rule: "normalized_code", confidence: 0.95 };

describe("combineCustomer", () => {
  it("boosts to 1.0 when buyer alias + PO prefix agree", () => {
    const r = combineCustomer(wal, parseBuyerPo("WAL-450240"), idMap);
    expect(r.confidence).toBe(1);
    expect(r.canonical).toBe("Walmart");
  });
  it("derives customer from PO prefix when buyer is unmatched (material)", () => {
    const none: EntityMatch = { canonical: null, masterId: null, rule: "unmatched", confidence: 0 };
    const r = combineCustomer(none, parseBuyerPo("WAL450240"), idMap);
    expect(r.canonical).toBe("Walmart");
    expect(r.rule).toBe("po_prefix");
    expect(r.confidence).toBe(0.9);
  });
  it("drops below threshold + flags when alias and PO prefix disagree", () => {
    const r = combineCustomer(wal, parseBuyerPo("COS-450240"), idMap);
    expect(r.confidence).toBeLessThan(REVIEW_THRESHOLD);
    expect(r.notes).toMatch(/conflict/i);
  });
});

describe("needsReview", () => {
  it("flags < 0.8", () => {
    expect(needsReview(0.79)).toBe(true);
    expect(needsReview(0.8)).toBe(false);
    expect(needsReview(0.95)).toBe(false);
  });
});
