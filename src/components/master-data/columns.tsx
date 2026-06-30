"use client";

import { type ColumnDef } from "@tanstack/react-table";
import { StatusBadge } from "~/components/shared/status-badge";
import type {
  MasterCustomerRow,
  MasterStyleRow,
  MasterMaterialRow,
  CrosswalkRow,
  FactSalesRow,
  FactProductionRow,
  FactMaterialRow,
  ReviewRow,
} from "~/server/tools/master-data/types";

function confidenceTone(
  confidence: number,
): "success" | "warning" | "danger" {
  if (confidence >= 0.9) return "success";
  if (confidence >= 0.8) return "warning";
  return "danger";
}

function ConfidenceBadge({ value }: { value: number }) {
  return (
    <StatusBadge tone={confidenceTone(value)}>
      {value.toFixed(2)}
    </StatusBadge>
  );
}

export const customerColumns: ColumnDef<MasterCustomerRow>[] = [
  { accessorKey: "master_id", header: "Master ID" },
  { accessorKey: "canonical_customer", header: "Canonical Customer" },
];

export const styleColumns: ColumnDef<MasterStyleRow>[] = [
  { accessorKey: "master_id", header: "Master ID" },
  { accessorKey: "canonical_style", header: "Canonical Style" },
];

export const materialColumns: ColumnDef<MasterMaterialRow>[] = [
  { accessorKey: "master_id", header: "Master ID" },
  { accessorKey: "canonical_code", header: "Canonical Code" },
  { accessorKey: "material_desc", header: "Description" },
];

export const crosswalkColumns: ColumnDef<CrosswalkRow>[] = [
  { accessorKey: "source_system", header: "Source" },
  { accessorKey: "source_record_id", header: "Record ID" },
  { accessorKey: "entity_type", header: "Entity" },
  { accessorKey: "raw_key", header: "Raw Key" },
  { accessorKey: "master_id", header: "Master ID" },
  { accessorKey: "match_rule", header: "Rule" },
  {
    accessorKey: "confidence",
    header: "Confidence",
    cell: ({ getValue }) => (
      <ConfidenceBadge value={getValue<number>()} />
    ),
  },
  { accessorKey: "notes", header: "Notes" },
];

export const salesColumns: ColumnDef<FactSalesRow>[] = [
  { accessorKey: "sales_order_no", header: "Order No" },
  { accessorKey: "customer_id", header: "Customer ID" },
  { accessorKey: "style_id", header: "Style ID" },
  { accessorKey: "order_key", header: "Order Key" },
  {
    accessorKey: "order_qty",
    header: "Qty",
    meta: { align: "right" },
  },
  {
    accessorKey: "unit_price",
    header: "Unit Price",
    meta: { align: "right" },
  },
  { accessorKey: "currency", header: "Currency" },
  { accessorKey: "order_date", header: "Order Date" },
  { accessorKey: "ship_date", header: "Ship Date" },
  { accessorKey: "status", header: "Status" },
  {
    accessorKey: "min_confidence",
    header: "Min Conf",
    meta: { align: "right" },
  },
];

export const productionColumns: ColumnDef<FactProductionRow>[] = [
  { accessorKey: "prod_order_no", header: "Order No" },
  { accessorKey: "customer_id", header: "Customer ID" },
  { accessorKey: "style_id", header: "Style ID" },
  { accessorKey: "order_key", header: "Order Key" },
  { accessorKey: "line", header: "Line" },
  {
    accessorKey: "planned_qty",
    header: "Planned Qty",
    meta: { align: "right" },
  },
  {
    accessorKey: "actual_qty",
    header: "Actual Qty",
    meta: { align: "right" },
  },
  { accessorKey: "start_date", header: "Start Date" },
  { accessorKey: "finish_date", header: "Finish Date" },
  { accessorKey: "status", header: "Status" },
  {
    accessorKey: "min_confidence",
    header: "Min Conf",
    meta: { align: "right" },
  },
];

export const materialFactColumns: ColumnDef<FactMaterialRow>[] = [
  { accessorKey: "material_po_no", header: "PO No" },
  { accessorKey: "material_id", header: "Material ID" },
  { accessorKey: "style_id", header: "Style ID" },
  { accessorKey: "customer_id", header: "Customer ID" },
  { accessorKey: "order_key", header: "Order Key" },
  { accessorKey: "qty", header: "Qty", meta: { align: "right" } },
  {
    accessorKey: "unit_cost",
    header: "Unit Cost",
    meta: { align: "right" },
  },
  { accessorKey: "currency", header: "Currency" },
  { accessorKey: "uom", header: "UOM" },
  { accessorKey: "color", header: "Color" },
  { accessorKey: "order_date", header: "Order Date" },
  {
    accessorKey: "min_confidence",
    header: "Min Conf",
    meta: { align: "right" },
  },
];

export const reviewColumns: ColumnDef<ReviewRow>[] = [
  { accessorKey: "source_system", header: "Source" },
  { accessorKey: "source_record_id", header: "Record ID" },
  { accessorKey: "reason", header: "Reason" },
  { accessorKey: "field", header: "Field" },
  { accessorKey: "raw_value", header: "Raw Value" },
  {
    accessorKey: "confidence",
    header: "Confidence",
    cell: ({ getValue }) => (
      <ConfidenceBadge value={getValue<number>()} />
    ),
  },
];
