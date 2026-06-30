import {
  normalizeQuantity, normalizePrice, normalizeCurrency, normalizeDate,
  normalizeStatus, normalizeLine, normalizeUom,
} from "./normalize";
import { parseBuyerPo } from "./buyer-po";
import { combineCustomer, needsReview } from "./crosswalk";
import type {
  RawRows, EntityMatch, CrosswalkRow, ReviewRow,
  FactSalesRow, FactProductionRow, FactMaterialRow, SourceSystem, EntityType,
} from "./types";

export type Resolvers = {
  customer: (raw: string) => EntityMatch;
  style: (raw: string) => EntityMatch;
  material: (raw: string) => EntityMatch;
  customerIdByCanonical: Map<string, string>;
};

function crosswalkRow(
  source_system: SourceSystem, source_record_id: string, entity_type: EntityType,
  raw_key: string, match: EntityMatch,
): CrosswalkRow {
  return {
    source_system, source_record_id, entity_type, raw_key,
    master_id: match.masterId ?? "",
    match_rule: match.rule, confidence: match.confidence, notes: match.notes ?? "",
  };
}

function pushReview(
  review: ReviewRow[], source_system: SourceSystem, id: string,
  field: string, raw_value: string, match: EntityMatch,
) {
  if (needsReview(match.confidence)) {
    review.push({
      source_system, source_record_id: id, field, raw_value,
      confidence: match.confidence,
      reason: match.notes || `low confidence ${field}`,
    });
  }
}

function flagDate(
  review: ReviewRow[], source_system: SourceSystem, id: string, field: string,
  raw: string, d: { ambiguous: boolean; invalid: boolean },
) {
  if (d.invalid && raw.trim() !== "") {
    review.push({ source_system, source_record_id: id, field, raw_value: raw, confidence: 0, reason: "invalid date" });
  } else if (d.ambiguous) {
    review.push({ source_system, source_record_id: id, field, raw_value: raw, confidence: 0.5, reason: "ambiguous date order" });
  }
}

export function buildSalesFacts(rows: RawRows, r: Resolvers) {
  const facts: FactSalesRow[] = [];
  const crosswalk: CrosswalkRow[] = [];
  const review: ReviewRow[] = [];
  for (const row of rows) {
    const id = row.sales_order_no ?? "";
    const po = parseBuyerPo(row.buyer_po);
    const cust = combineCustomer(r.customer(row.buyer_name ?? ""), po, r.customerIdByCanonical);
    const style = r.style(row.style_code ?? "");
    const order = normalizeDate(row.order_date);
    const ship = normalizeDate(row.ship_date);
    crosswalk.push(crosswalkRow("sales", id, "customer", row.buyer_name ?? "", cust));
    crosswalk.push(crosswalkRow("sales", id, "style", row.style_code ?? "", style));
    pushReview(review, "sales", id, "customer", row.buyer_name ?? "", cust);
    pushReview(review, "sales", id, "style", row.style_code ?? "", style);
    flagDate(review, "sales", id, "order_date", row.order_date ?? "", order);
    flagDate(review, "sales", id, "ship_date", row.ship_date ?? "", ship);
    facts.push({
      sales_order_no: id, customer_id: cust.masterId, style_id: style.masterId,
      order_key: po.orderKey, order_qty: normalizeQuantity(row.order_qty),
      unit_price: normalizePrice(row.unit_price), currency: normalizeCurrency(row.currency),
      order_date: order.iso, ship_date: ship.iso, status: normalizeStatus(row.status),
      min_confidence: Math.min(cust.confidence, style.confidence),
    });
  }
  return { facts, crosswalk, review };
}

export function buildProductionFacts(rows: RawRows, r: Resolvers) {
  const facts: FactProductionRow[] = [];
  const crosswalk: CrosswalkRow[] = [];
  const review: ReviewRow[] = [];
  for (const row of rows) {
    const id = row.prod_order_no ?? "";
    const po = parseBuyerPo(row.buyer_po_ref);
    const cust = combineCustomer(r.customer(row.buyer ?? ""), po, r.customerIdByCanonical);
    const style = r.style(row.style_ref ?? "");
    const start = normalizeDate(row.start_date);
    const finish = normalizeDate(row.finish_date);
    crosswalk.push(crosswalkRow("production", id, "customer", row.buyer ?? "", cust));
    crosswalk.push(crosswalkRow("production", id, "style", row.style_ref ?? "", style));
    pushReview(review, "production", id, "customer", row.buyer ?? "", cust);
    pushReview(review, "production", id, "style", row.style_ref ?? "", style);
    flagDate(review, "production", id, "start_date", row.start_date ?? "", start);
    flagDate(review, "production", id, "finish_date", row.finish_date ?? "", finish);
    facts.push({
      prod_order_no: id, customer_id: cust.masterId, style_id: style.masterId,
      order_key: po.orderKey, line: normalizeLine(row.line),
      planned_qty: normalizeQuantity(row.planned_qty), actual_qty: normalizeQuantity(row.actual_qty),
      start_date: start.iso, finish_date: finish.iso, status: normalizeStatus(row.status),
      min_confidence: Math.min(cust.confidence, style.confidence),
    });
  }
  return { facts, crosswalk, review };
}

export function buildMaterialFacts(rows: RawRows, r: Resolvers) {
  const facts: FactMaterialRow[] = [];
  const crosswalk: CrosswalkRow[] = [];
  const review: ReviewRow[] = [];
  for (const row of rows) {
    const id = row.material_po_no ?? "";
    const po = parseBuyerPo(row.buyer_po);
    // Material POs carry no buyer name so customer is intentionally unresolved; will be routed to review for manual reconciliation
    const cust = combineCustomer({ canonical: null, masterId: null, rule: "unmatched", confidence: 0 }, po, r.customerIdByCanonical);
    const style = r.style(row.related_style ?? "");
    const mat = r.material(row.material_code ?? "");
    const order = normalizeDate(row.order_date);
    crosswalk.push(crosswalkRow("material", id, "material", row.material_code ?? "", mat));
    crosswalk.push(crosswalkRow("material", id, "style", row.related_style ?? "", style));
    crosswalk.push(crosswalkRow("material", id, "customer", row.buyer_po ?? "", cust));
    pushReview(review, "material", id, "material", row.material_code ?? "", mat);
    pushReview(review, "material", id, "style", row.related_style ?? "", style);
    pushReview(review, "material", id, "customer", row.buyer_po ?? "", cust);
    flagDate(review, "material", id, "order_date", row.order_date ?? "", order);
    facts.push({
      material_po_no: id, material_id: mat.masterId, style_id: style.masterId,
      customer_id: cust.masterId, order_key: po.orderKey,
      qty: normalizeQuantity(row.qty), unit_cost: normalizePrice(row.unit_cost),
      currency: normalizeCurrency(row.currency), uom: normalizeUom(row.uom),
      color: row.color ? row.color.trim() : null, order_date: order.iso,
      min_confidence: Math.min(mat.confidence, style.confidence),
    });
  }
  return { facts, crosswalk, review };
}
