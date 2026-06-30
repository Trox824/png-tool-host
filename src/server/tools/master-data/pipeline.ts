import { parseCsv } from "./parse";
import { buildCustomerResolver, type AliasRow } from "./resolve-customer";
import { buildStyleResolver } from "./resolve-style";
import { buildMaterialResolver } from "./resolve-material";
import { buildSalesFacts, buildProductionFacts, buildMaterialFacts, type Resolvers } from "./facts";
import { dedupeByKey } from "./dedupe";
import { buildDqReport } from "./dq-report";
import type { PipelineResult, SourceSystem } from "./types";

export function runPipeline(raw: {
  sales?: string; material?: string; production?: string; aliases?: string;
}): PipelineResult {
  const sales = raw.sales ? parseCsv(raw.sales) : [];
  const production = raw.production ? parseCsv(raw.production) : [];
  const material = raw.material ? parseCsv(raw.material) : [];
  const aliasRows = (raw.aliases ? parseCsv(raw.aliases) : []) as unknown as AliasRow[];

  // Customers from alias table.
  const { master: masterCustomer, resolve: resolveCustomer } = buildCustomerResolver(
    aliasRows.map((a) => ({ canonical_customer: a.canonical_customer, alias: a.alias })),
  );
  const customerIdByCanonical = new Map(masterCustomer.map((c) => [c.canonical_customer, c.master_id]));

  // Styles from every style column across files.
  const allStyleRaw = [
    ...sales.map((r) => r.style_code),
    ...production.map((r) => r.style_ref),
    ...material.map((r) => r.related_style),
  ].filter(Boolean);
  const { master: masterStyle, resolve: resolveStyle } = buildStyleResolver(allStyleRaw);

  // Materials from material file.
  const { master: masterMaterial, resolve: resolveMaterial } = buildMaterialResolver(
    material.map((r) => ({ code: r.material_code ?? "", desc: r.material_desc ?? "" })),
  );

  const resolvers: Resolvers = {
    customer: resolveCustomer, style: resolveStyle, material: resolveMaterial, customerIdByCanonical,
  };

  const s = buildSalesFacts(sales, resolvers);
  const p = buildProductionFacts(production, resolvers);
  const m = buildMaterialFacts(material, resolvers);

  // Dedupe facts by source record id (post-normalization).
  const salesDedup = dedupeByKey(s.facts, (f) => f.sales_order_no);
  const prodDedup = dedupeByKey(p.facts, (f) => f.prod_order_no);
  const matDedup = dedupeByKey(m.facts, (f) => f.material_po_no);

  const duplicates = [
    ...salesDedup.duplicates.map((d) => ({ source_system: "sales" as SourceSystem, id: d.sales_order_no })),
    ...prodDedup.duplicates.map((d) => ({ source_system: "production" as SourceSystem, id: d.prod_order_no })),
    ...matDedup.duplicates.map((d) => ({ source_system: "material" as SourceSystem, id: d.material_po_no })),
  ];

  const crosswalk = [...s.crosswalk, ...p.crosswalk, ...m.crosswalk];
  const reviewQueue = [...s.review, ...p.review, ...m.review];

  const { markdown, stats } = buildDqReport({
    counts: { sales: sales.length, production: production.length, material: material.length },
    masterCustomer, masterStyle, masterMaterial, crosswalk, reviewQueue, duplicates,
  });

  return {
    masterCustomer, masterStyle, masterMaterial, crosswalk,
    factSales: salesDedup.kept, factProduction: prodDedup.kept, factMaterial: matDedup.kept,
    reviewQueue, dqReportMarkdown: markdown, dqStats: stats,
  };
}
