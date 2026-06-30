import type { EntityMatch } from "./types";
import type { BuyerPo } from "./buyer-po";

export const REVIEW_THRESHOLD = 0.8;

export function needsReview(confidence: number): boolean {
  return confidence < REVIEW_THRESHOLD;
}

export function combineCustomer(
  buyerMatch: EntityMatch,
  po: BuyerPo,
  customerIdByCanonical: Map<string, string>,
): EntityMatch {
  const poCustomer = po.customer;
  // Both present:
  if (buyerMatch.canonical && poCustomer) {
    if (buyerMatch.canonical === poCustomer) {
      return { ...buyerMatch, confidence: 1, rule: buyerMatch.rule, notes: "buyer + PO prefix agree" };
    }
    return {
      ...buyerMatch,
      confidence: 0.5,
      notes: `conflict: buyer=${buyerMatch.canonical} vs PO prefix=${poCustomer}`,
    };
  }
  // Buyer only:
  if (buyerMatch.canonical) return buyerMatch;
  // PO only (material rows with no buyer column):
  if (poCustomer) {
    return {
      canonical: poCustomer,
      masterId: customerIdByCanonical.get(poCustomer) ?? null,
      rule: "po_prefix",
      confidence: 0.9,
      notes: "derived from PO prefix",
    };
  }
  return { canonical: null, masterId: null, rule: "unmatched", confidence: 0, notes: "no buyer, no PO" };
}
