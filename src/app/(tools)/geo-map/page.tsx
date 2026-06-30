"use client";

import dynamic from "next/dynamic";
import { PageHeader } from "~/components/shared/page-header";
import { MatchReportPanel } from "~/modules/geo-map/match-report-panel";

const MapView = dynamic(() => import("~/modules/geo-map/map-view").then((m) => m.MapView), {
  ssr: false,
  loading: () => <div className="p-6 text-ink-muted">Loading map…</div>,
});

export default function GeoMapPage() {
  return (
    <div className="flex h-full flex-col">
      <PageHeader title="Geo Wage Map" description="2026 minimum wage by commune (NĐ 293/2025)" />
      <div className="flex min-h-0 flex-1 gap-4 p-4">
        <div className="relative min-h-0 flex-1">
          <MapView />
        </div>
        <aside className="w-72 shrink-0 overflow-y-auto">
          <MatchReportPanel />
        </aside>
      </div>
    </div>
  );
}
