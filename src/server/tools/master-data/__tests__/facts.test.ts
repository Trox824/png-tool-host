import { describe, it, expect } from "vitest";
import { buildSalesFacts, type Resolvers } from "~/server/tools/master-data/facts";

const resolvers: Resolvers = {
  customer: (raw) => raw.toLowerCase().includes("mlb")
    ? { canonical: "MLB", masterId: "CUST-0002", rule: "exact_alias", confidence: 1 }
    : { canonical: null, masterId: null, rule: "unmatched", confidence: 0 },
  style: (raw) => raw.replace(/\D/g, "") === "7788"
    ? { canonical: "ST-7788", masterId: "STYLE-0007", rule: "normalized_code", confidence: 0.95 }
    : { canonical: null, masterId: null, rule: "unmatched", confidence: 0 },
  material: () => ({ canonical: null, masterId: null, rule: "unmatched", confidence: 0 }),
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
});
