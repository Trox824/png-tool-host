"use client";

import { Tabs, TabsList, TabsTrigger, TabsContent } from "~/components/ui/tabs";
import { DataTable } from "~/components/shared/data-table";
import {
  customerColumns,
  styleColumns,
  materialColumns,
  crosswalkColumns,
  salesColumns,
  productionColumns,
  materialFactColumns,
  reviewColumns,
} from "./columns";
import type { PipelineResult } from "~/server/tools/master-data/types";

interface ResultsTabsProps {
  result: PipelineResult;
}

export function ResultsTabs({ result }: ResultsTabsProps) {
  return (
    <Tabs defaultValue="customers" className="flex flex-col gap-4">
      <TabsList className="flex h-auto w-full flex-wrap justify-start gap-1 bg-transparent p-0">
        <TabsTrigger value="customers">Customers</TabsTrigger>
        <TabsTrigger value="styles">Styles</TabsTrigger>
        <TabsTrigger value="materials">Materials</TabsTrigger>
        <TabsTrigger value="crosswalk">Crosswalk</TabsTrigger>
        <TabsTrigger value="sales">Sales</TabsTrigger>
        <TabsTrigger value="production">Production</TabsTrigger>
        <TabsTrigger value="material-facts">Material</TabsTrigger>
        <TabsTrigger value="review">Review queue</TabsTrigger>
        <TabsTrigger value="dq">DQ report</TabsTrigger>
      </TabsList>

      <TabsContent value="customers">
        <DataTable
          columns={customerColumns}
          data={result.masterCustomer}
          searchPlaceholder="Search…"
          pageSize={20}
          emptyMessage="No customers"
        />
      </TabsContent>

      <TabsContent value="styles">
        <DataTable
          columns={styleColumns}
          data={result.masterStyle}
          searchPlaceholder="Search…"
          pageSize={20}
          emptyMessage="No styles"
        />
      </TabsContent>

      <TabsContent value="materials">
        <DataTable
          columns={materialColumns}
          data={result.masterMaterial}
          searchPlaceholder="Search…"
          pageSize={20}
          emptyMessage="No materials"
        />
      </TabsContent>

      <TabsContent value="crosswalk">
        <DataTable
          columns={crosswalkColumns}
          data={result.crosswalk}
          searchPlaceholder="Search…"
          pageSize={20}
          emptyMessage="No crosswalk entries"
        />
      </TabsContent>

      <TabsContent value="sales">
        <DataTable
          columns={salesColumns}
          data={result.factSales}
          searchPlaceholder="Search…"
          pageSize={20}
          emptyMessage="No sales records"
        />
      </TabsContent>

      <TabsContent value="production">
        <DataTable
          columns={productionColumns}
          data={result.factProduction}
          searchPlaceholder="Search…"
          pageSize={20}
          emptyMessage="No production records"
        />
      </TabsContent>

      <TabsContent value="material-facts">
        <DataTable
          columns={materialFactColumns}
          data={result.factMaterial}
          searchPlaceholder="Search…"
          pageSize={20}
          emptyMessage="No material records"
        />
      </TabsContent>

      <TabsContent value="review">
        <DataTable
          columns={reviewColumns}
          data={result.reviewQueue}
          searchPlaceholder="Search…"
          pageSize={20}
          emptyMessage="No items in review queue"
        />
      </TabsContent>

      <TabsContent value="dq">
        <pre className="whitespace-pre-wrap text-sm text-ink">
          {result.dqReportMarkdown}
        </pre>
      </TabsContent>
    </Tabs>
  );
}
