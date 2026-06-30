import { describe, it, expect } from "vitest";
import { buildDqReport } from "~/server/tools/master-data/dq-report";

describe("buildDqReport", () => {
  const { markdown, stats } = buildDqReport({
    counts: { sales: 60, production: 46, material: 48 },
    masterCustomer: [{ master_id: "CUST-0001", canonical_customer: "Costco" }],
    masterStyle: [{ master_id: "STYLE-0001", canonical_style: "ST-1024" }],
    masterMaterial: [{ master_id: "MAT-0001", canonical_code: "FAB-77", material_desc: "x" }],
    crosswalk: [],
    reviewQueue: [
      { source_system: "sales", source_record_id: "SO-002", field: "order_date", raw_value: "4/12/2025", confidence: 0.5, reason: "ambiguous date order" },
    ],
    duplicates: [{ source_system: "sales", id: "SO-009" }],
  });

  it("reports row counts and entity counts", () => {
    expect(stats.sales_rows).toBe(60);
    expect(stats.customers_created).toBe(1);
    expect(stats.duplicates).toBe(1);
    expect(stats.review_items).toBe(1);
  });
  it("renders markdown with a human-review section", () => {
    expect(markdown).toMatch(/# Data Quality Report/);
    expect(markdown).toMatch(/Human Review/i);
    expect(markdown).toMatch(/SO-002/);
  });
});
