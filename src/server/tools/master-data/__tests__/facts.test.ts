import { describe, it, expect } from "vitest";
import {
  buildSalesFacts, buildProductionFacts, buildMaterialFacts, type Resolvers,
} from "~/server/tools/master-data/facts";

const resolvers: Resolvers = {
  customer: (raw) => raw.toLowerCase().includes("mlb")
    ? { canonical: "MLB", masterId: "CUST-0002", rule: "exact_alias", confidence: 1 }
    : { canonical: null, masterId: null, rule: "unmatched", confidence: 0 },
  style: (raw) => raw.replace(/\D/g, "") === "7788"
    ? { canonical: "ST-7788", masterId: "STYLE-0007", rule: "normalized_code", confidence: 0.95 }
    : { canonical: null, masterId: null, rule: "unmatched", confidence: 0 },
  material: (raw) => raw === "FAB-001"
    ? { canonical: "FAB-001", masterId: "MAT-0001", rule: "exact_alias", confidence: 1 }
    : { canonical: null, masterId: null, rule: "unmatched", confidence: 0 },
  customerIdByCanonical: new Map([["MLB", "CUST-0002"]]),
};

describe("buildSalesFacts", () => {
  const rows = [{
    sales_order_no: "SO-001", buyer_name: "MLB", buyer_po: "MLB-450001",
    style_code: "ST 7788", order_qty: "8,000", unit_price: "4.10", currency: "usd",
    order_date: "2025-05-08", ship_date: "", status: "Confirmed",
  }];
  const { facts, crosswalk, review } = buildSalesFacts(rows, resolvers);

  it("normalizes values and links master ids", () => {
    expect(facts[0]).toMatchObject({
      sales_order_no: "SO-001", customer_id: "CUST-0002", style_id: "STYLE-0007",
      order_key: "450001", order_qty: 8000, unit_price: 4.1, currency: "USD",
      order_date: "2025-05-08", ship_date: null, status: "Confirmed",
    });
  });
  it("emits crosswalk rows for customer + style", () => {
    expect(crosswalk.filter((c) => c.source_record_id === "SO-001").map((c) => c.entity_type).sort())
      .toEqual(["customer", "style"]);
  });
  it("does not flag a fully-resolved row", () => {
    expect(review).toHaveLength(0);
  });
  it("never drops a row even when customer and style both unmatched (confidence 0)", () => {
    const unresolvableRows = [{
      sales_order_no: "SO-LOW", buyer_name: "UnknownBuyer", buyer_po: "UNK-999",
      style_code: "UNKNOWN-STYLE", order_qty: "100", unit_price: "5.00", currency: "usd",
      order_date: "2025-06-01", ship_date: "2025-06-15", status: "Pending",
    }];
    const { facts: lowConfFacts, review: lowConfReview } = buildSalesFacts(unresolvableRows, resolvers);

    expect(lowConfFacts).toHaveLength(1);
    const lowFact = lowConfFacts[0]!;
    expect(lowFact.sales_order_no).toBe("SO-LOW");
    expect(lowFact.customer_id).toBeNull();
    expect(lowFact.style_id).toBeNull();
    expect(lowFact.min_confidence).toBe(0);

    const reviewItems = lowConfReview.filter((r) => r.source_record_id === "SO-LOW");
    expect(reviewItems.length).toBeGreaterThan(0);
    const customerReview = reviewItems.some((r) => r.field === "customer");
    const styleReview = reviewItems.some((r) => r.field === "style");
    expect(customerReview || styleReview).toBe(true);
  });
});

describe("buildProductionFacts", () => {
  const rows = [{
    prod_order_no: "PO-001", buyer: "MLB", buyer_po_ref: "MLB-450002",
    style_ref: "ST 7788", line: "1", planned_qty: "5,000", actual_qty: "4,900",
    start_date: "2025-05-10", finish_date: "2025-06-10", status: "In Progress",
  }];
  const { facts, review } = buildProductionFacts(rows, resolvers);

  it("maps production fact fields correctly", () => {
    expect(facts[0]).toMatchObject({
      prod_order_no: "PO-001", customer_id: "CUST-0002", style_id: "STYLE-0007",
      order_key: "450002", line: "L1", planned_qty: 5000, actual_qty: 4900,
      start_date: "2025-05-10", finish_date: "2025-06-10", status: "In Progress",
    });
  });

  it("flags low-confidence production matches for review", () => {
    const lowConfRows = [{
      prod_order_no: "PO-LOW", buyer: "Unknown", buyer_po_ref: "UNK-999",
      style_ref: "UNKNOWN", line: "A", planned_qty: "100", actual_qty: "50",
      start_date: "2025-06-01", finish_date: "2025-06-20", status: "Pending",
    }];
    const { facts: lcFacts, review: lcReview } = buildProductionFacts(lowConfRows, resolvers);

    const lcFact = lcFacts[0]!;
    expect(lcFact.prod_order_no).toBe("PO-LOW");
    expect(lcFact.min_confidence).toBe(0);
    expect(lcReview.filter((r) => r.source_record_id === "PO-LOW").length).toBeGreaterThan(0);
  });
});

describe("buildMaterialFacts", () => {
  const rows = [{
    material_po_no: "MPO-001", material_code: "FAB-001", related_style: "ST 7788",
    buyer_po: "MLB-450003", qty: "2,000", unit_cost: "15.50", currency: "usd",
    order_date: "2025-05-15", uom: "YDS", color: "Blue",
  }];
  const { facts, review } = buildMaterialFacts(rows, resolvers);

  it("maps material fact fields correctly", () => {
    expect(facts[0]).toMatchObject({
      material_po_no: "MPO-001", material_id: "MAT-0001", style_id: "STYLE-0007",
      customer_id: "CUST-0002", order_key: "450003", qty: 2000, unit_cost: 15.5,
      currency: "USD", uom: "yds", color: "Blue", order_date: "2025-05-15",
    });
  });

  it("routes material facts with unmatched customer to review despite resolution attempt", () => {
    const matRows = [{
      material_po_no: "MPO-002", material_code: "FAB-001", related_style: "ST 7788",
      buyer_po: "XYZ-888", qty: "1,000", unit_cost: "12.00", currency: "eur",
      order_date: "2025-05-20", uom: "KG", color: "Red",
    }];
    const { facts: matFacts, review: matReview } = buildMaterialFacts(matRows, resolvers);

    const matFact = matFacts[0]!;
    expect(matFact.material_po_no).toBe("MPO-002");
    expect(matFact.customer_id).toBeNull();
    expect(matFact.min_confidence).toBeLessThan(1);

    const custReview = matReview.filter((r) => r.source_record_id === "MPO-002" && r.field === "customer");
    expect(custReview.length).toBeGreaterThan(0);
  });
});
