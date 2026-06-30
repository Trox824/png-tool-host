"use client";

import { useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "~/components/shared/page-header";
import { UploadZone } from "~/components/master-data/upload-zone";
import { ResultsTabs } from "~/components/master-data/results-tabs";
import { Button } from "~/components/ui/button";
import { buildOutputZip } from "~/lib/zip-export";
import { api } from "~/trpc/react";
import type { PipelineResult } from "~/server/tools/master-data/types";

export default function MasterDataPage() {
  const [result, setResult] = useState<PipelineResult | null>(null);

  const mutation = api.masterData.process.useMutation({
    onSuccess: (data) => {
      setResult(data);
    },
    onError: (err) => {
      toast.error(err.message ?? "Processing failed");
    },
  });

  function handleProcess(files: {
    sales?: string;
    production?: string;
    material?: string;
    aliases?: string;
  }) {
    setResult(null);
    mutation.mutate(files);
  }

  async function handleDownloadZip() {
    if (!result) return;
    try {
      const blob = await buildOutputZip(result);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "png-master-data-output.zip";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to build ZIP",
      );
    }
  }

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="Master Data Cleaner"
        description="Upload Sales, Production, Material, and Buyer Aliases CSVs to generate clean master data."
      />

      <UploadZone
        onProcess={handleProcess}
        isLoading={mutation.isPending}
      />

      {mutation.isPending && (
        <p className="text-sm text-ink-subtle">Processing data…</p>
      )}

      {result && (
        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-ink">Results</h2>
            <Button variant="outline" onClick={() => void handleDownloadZip()}>
              Download ZIP
            </Button>
          </div>
          <ResultsTabs result={result} />
        </div>
      )}
    </div>
  );
}
