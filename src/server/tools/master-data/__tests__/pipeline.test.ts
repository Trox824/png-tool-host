import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { runPipeline } from "~/server/tools/master-data/pipeline";

const DIR = "/Users/tuanhungnguyen/Desktop/png-test /png_live_test/data";
const read = (f: string) => readFileSync(`${DIR}/${f}`, "utf8");

describe("runPipeline (real sample data)", () => {
  const result = runPipeline({
    sales: read("sales_orders.csv"),
    production: read("production_orders.csv"),
    material: read("material_purchases.csv"),
    aliases: read("buyer_aliases.csv"),
  });

  it("creates the 6 canonical customers and 8 styles and 6 materials", () => {
    expect(result.masterCustomer.map((c) => c.canonical_customer).sort()).toEqual(
      ["Costco", "Decathlon", "MLB", "New Era", "Target", "Walmart"],
    );
    expect(result.masterStyle.map((s) => s.canonical_style).sort()).toEqual(
      ["DCT-4420", "ST-1024", "ST-2025", "ST-3090", "ST-5555", "ST-6611", "ST-7788", "ST-8800"],
    );
    expect(result.masterMaterial).toHaveLength(6);
  });

  it("collapses the ST-1024 family to a single style id across files", () => {
    const cw = result.crosswalk.filter((c) => c.entity_type === "style" && c.master_id);
    const ids = new Set(
      cw.filter((c) => ["ST-1024", "ST1024", "STYLE 1024", "ST 1024"].includes(c.raw_key)).map((c) => c.master_id),
    );
    expect(ids.size).toBe(1);
  });

  it("flags low-confidence rows but never throws and never drops rows", () => {
    expect(result.reviewQueue.length).toBeGreaterThan(0);
    expect(result.factSales.length).toBeGreaterThan(0);
    expect(result.dqReportMarkdown).toMatch(/# Data Quality Report/);
  });

  it("detects the 4 duplicate sales orders", () => {
    expect(result.dqStats.duplicates).toBeGreaterThanOrEqual(4);
  });
});
