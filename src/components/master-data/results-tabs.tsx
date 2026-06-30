"use client";

import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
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
      <TabsList
        variant="line"
        className="h-auto w-full flex-wrap justify-start"
      >
        <TabsTrigger value="customers" className="flex-none">
          Customers
        </TabsTrigger>
        <TabsTrigger value="styles" className="flex-none">
          Styles
        </TabsTrigger>
        <TabsTrigger value="materials" className="flex-none">
          Materials
        </TabsTrigger>
        <TabsTrigger value="crosswalk" className="flex-none">
          Crosswalk
        </TabsTrigger>
        <TabsTrigger value="sales" className="flex-none">
          Sales
        </TabsTrigger>
        <TabsTrigger value="production" className="flex-none">
          Production
        </TabsTrigger>
        <TabsTrigger value="material-facts" className="flex-none">
          Material
        </TabsTrigger>
        <TabsTrigger value="review" className="flex-none">
          Review queue
        </TabsTrigger>
        <TabsTrigger value="dq" className="flex-none">
          DQ report
        </TabsTrigger>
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
        <div className="dq-report max-w-none text-sm text-ink [&_h1]:mb-3 [&_h1]:mt-5 [&_h1]:text-xl [&_h1]:font-semibold [&_h1]:text-ink [&_h2]:mb-2 [&_h2]:mt-4 [&_h2]:text-base [&_h2]:font-semibold [&_h2]:text-ink [&_h3]:mb-1 [&_h3]:mt-3 [&_h3]:text-sm [&_h3]:font-semibold [&_h3]:text-ink [&_p]:mb-2 [&_p]:text-ink-subtle [&_ul]:mb-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:text-ink-subtle [&_ol]:mb-2 [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:text-ink-subtle [&_li]:mb-0.5 [&_code]:rounded [&_code]:bg-surface-2 [&_code]:px-1 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-xs [&_pre]:mb-2 [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:bg-surface-2 [&_pre]:p-3 [&_pre_code]:bg-transparent [&_pre_code]:p-0 [&_table]:mb-4 [&_table]:w-full [&_table]:border-collapse [&_table]:text-xs [&_td]:border [&_td]:border-hairline [&_td]:px-3 [&_td]:py-1.5 [&_td]:text-ink-subtle [&_th]:border [&_th]:border-hairline [&_th]:bg-surface-2 [&_th]:px-3 [&_th]:py-1.5 [&_th]:text-left [&_th]:font-medium [&_th]:text-ink [&_hr]:my-4 [&_hr]:border-hairline [&_blockquote]:border-l-2 [&_blockquote]:border-hairline [&_blockquote]:pl-3 [&_blockquote]:text-ink-subtle">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>
            {result.dqReportMarkdown}
          </ReactMarkdown>
        </div>
      </TabsContent>
    </Tabs>
  );
}
