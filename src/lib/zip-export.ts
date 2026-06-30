import JSZip from "jszip";
import { toCsv } from "./csv-export";
import type { PipelineResult } from "~/server/tools/master-data/types";

export async function buildOutputZip(result: PipelineResult): Promise<Blob> {
  const zip = new JSZip();
  zip.file("master_customer.csv", toCsv(result.masterCustomer));
  zip.file("master_style.csv", toCsv(result.masterStyle));
  zip.file("master_material.csv", toCsv(result.masterMaterial));
  zip.file("crosswalk_ids.csv", toCsv(result.crosswalk));
  zip.file("fact_sales_clean.csv", toCsv(result.factSales));
  zip.file("fact_production_clean.csv", toCsv(result.factProduction));
  zip.file("fact_material_clean.csv", toCsv(result.factMaterial));
  zip.file("data_quality_report.md", result.dqReportMarkdown);
  return zip.generateAsync({ type: "blob" });
}
