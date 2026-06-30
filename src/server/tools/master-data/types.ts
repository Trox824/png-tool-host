import { z } from "zod";

export type SourceSystem = "sales" | "material" | "production";
export type EntityType = "customer" | "style" | "material";
export type MatchRule =
  | "exact_alias"
  | "normalized_code"
  | "po_prefix"
  | "fuzzy_token"
  | "unmatched";

export type EntityMatch = {
  canonical: string | null;
  masterId: string | null;
  rule: MatchRule;
  confidence: number;
  notes?: string;
};

export type NormalizedDate = {
  iso: string | null;
  ambiguous: boolean;
  invalid: boolean;
};

export type CrosswalkRow = {
  source_system: SourceSystem;
  source_record_id: string;
  entity_type: EntityType;
  raw_key: string;
  master_id: string;
  match_rule: MatchRule;
  confidence: number;
  notes: string;
};

export type RawRows = Record<string, string>[];

export const RawFilesSchema = z.object({
  sales: z.string().optional(),
  material: z.string().optional(),
  production: z.string().optional(),
  aliases: z.string().optional(),
});
export type RawFiles = z.infer<typeof RawFilesSchema>;

export type MasterCustomerRow = {
  master_id: string;
  canonical_customer: string;
};
export type MasterStyleRow = {
  master_id: string;
  canonical_style: string;
};
export type MasterMaterialRow = {
  master_id: string;
  canonical_code: string;
  material_desc: string;
};

export type FactSalesRow = {
  sales_order_no: string;
  customer_id: string | null;
  style_id: string | null;
  order_key: string | null;
  order_qty: number | null;
  unit_price: number | null;
  currency: string | null;
  order_date: string | null;
  ship_date: string | null;
  status: string | null;
  min_confidence: number;
};
export type FactProductionRow = {
  prod_order_no: string;
  customer_id: string | null;
  style_id: string | null;
  order_key: string | null;
  line: string | null;
  planned_qty: number | null;
  actual_qty: number | null;
  start_date: string | null;
  finish_date: string | null;
  status: string | null;
  min_confidence: number;
};
export type FactMaterialRow = {
  material_po_no: string;
  material_id: string | null;
  style_id: string | null;
  customer_id: string | null;
  order_key: string | null;
  qty: number | null;
  unit_cost: number | null;
  currency: string | null;
  uom: string | null;
  color: string | null;
  order_date: string | null;
  min_confidence: number;
};

export type ReviewRow = {
  source_system: SourceSystem;
  source_record_id: string;
  reason: string;
  field: string;
  raw_value: string;
  confidence: number;
};

export type PipelineResult = {
  masterCustomer: MasterCustomerRow[];
  masterStyle: MasterStyleRow[];
  masterMaterial: MasterMaterialRow[];
  crosswalk: CrosswalkRow[];
  factSales: FactSalesRow[];
  factProduction: FactProductionRow[];
  factMaterial: FactMaterialRow[];
  reviewQueue: ReviewRow[];
  dqReportMarkdown: string;
  dqStats: Record<string, number>;
};
