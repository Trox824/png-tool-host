import type {
  SourceSystem, MasterCustomerRow, MasterStyleRow, MasterMaterialRow, CrosswalkRow, ReviewRow,
} from "./types";

export type DqInput = {
  counts: Record<SourceSystem, number>;
  masterCustomer: MasterCustomerRow[];
  masterStyle: MasterStyleRow[];
  masterMaterial: MasterMaterialRow[];
  crosswalk: CrosswalkRow[];
  reviewQueue: ReviewRow[];
  duplicates: { source_system: SourceSystem; id: string }[];
};

export function buildDqReport(input: DqInput): { markdown: string; stats: Record<string, number> } {
  const unmatched = input.crosswalk.filter((c) => c.match_rule === "unmatched").length;
  const invalidDates = input.reviewQueue.filter((r) => r.reason === "invalid date").length;
  const ambiguousDates = input.reviewQueue.filter((r) => r.reason === "ambiguous date order").length;
  const lowConf = input.reviewQueue.filter((r) => r.confidence < 0.8 && r.reason !== "invalid date" && r.reason !== "ambiguous date order").length;

  const stats: Record<string, number> = {
    sales_rows: input.counts.sales, production_rows: input.counts.production, material_rows: input.counts.material,
    customers_created: input.masterCustomer.length,
    styles_created: input.masterStyle.length,
    materials_created: input.masterMaterial.length,
    duplicates: input.duplicates.length,
    unmatched, invalid_dates: invalidDates, ambiguous_dates: ambiguousDates, low_confidence: lowConf,
    review_items: input.reviewQueue.length,
  };

  const top = [...input.reviewQueue].sort((a, b) => a.confidence - b.confidence).slice(0, 25);
  const reviewTable = [
    "| source | record | field | raw value | confidence | reason |",
    "| --- | --- | --- | --- | --- | --- |",
    ...top.map((r) => `| ${r.source_system} | ${r.source_record_id} | ${r.field} | ${r.raw_value} | ${r.confidence} | ${r.reason} |`),
  ].join("\n");

  const dupTable = input.duplicates.length
    ? input.duplicates.map((d) => `- ${d.source_system}: ${d.id}`).join("\n")
    : "_none_";

  const markdown = `# Data Quality Report

## Row counts by source
- sales: ${stats.sales_rows}
- production: ${stats.production_rows}
- material: ${stats.material_rows}

## Master entities created
- customers: ${stats.customers_created}
- styles: ${stats.styles_created}
- materials: ${stats.materials_created}

## Issues
- duplicates: ${stats.duplicates}
- unmatched references: ${stats.unmatched}
- invalid dates: ${stats.invalid_dates}
- ambiguous dates: ${stats.ambiguous_dates}
- low-confidence matches: ${stats.low_confidence}
- total review items: ${stats.review_items}

## Duplicates
${dupTable}

## Top records needing Human Review
${reviewTable}
`;

  return { markdown, stats };
}
