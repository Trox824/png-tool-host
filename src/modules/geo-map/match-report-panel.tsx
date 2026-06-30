"use client";

import { useEffect, useState } from "react";
import type { MatchReport } from "~/server/tools/geo-map/report";

export function MatchReportPanel() {
  const [r, setR] = useState<MatchReport | null>(null);
  const [fetchError, setFetchError] = useState<string | null>(null);

  useEffect(() => {
    void fetch("/geo/match-report.json")
      .then((res) => {
        if (!res.ok) throw new Error(`Failed to load match report (${res.status})`);
        return res.json();
      })
      .then((data: MatchReport) => setR(data))
      .catch((err: unknown) => {
        setFetchError(err instanceof Error ? err.message : "Failed to load match report");
      });
  }, []);

  if (fetchError) {
    return (
      <div className="rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-700">
        <strong>Match report unavailable</strong>
        <br />
        <span className="text-ink-muted">{fetchError}</span>
      </div>
    );
  }

  if (!r) {
    return (
      <div className="rounded-lg border border-hairline bg-surface-1 p-4 text-sm text-ink-muted">
        Loading match report…
      </div>
    );
  }

  const exact = r.byMethod.exact ?? 0;
  const fuzzy = r.byMethod.fuzzy ?? 0;

  return (
    <div className="rounded-lg border border-hairline bg-surface-1 p-4 text-sm">
      <div className="mb-2 font-medium">Match report</div>
      <ul className="space-y-1 text-ink-muted">
        <li>Total communes: {r.total}</li>
        <li>
          Exact: {exact} · Fuzzy: {fuzzy}
        </li>
        <li>Residual fallback: {r.residual ?? 0}</li>
        <li>Unmatched: {r.unmatched ?? 0}</li>
      </ul>
      {Array.isArray(r.rules) && r.rules.length > 0 && (
        <>
          <div className="mb-1 mt-3 font-medium">Normalization rules</div>
          <ul className="list-disc space-y-1 pl-5 text-ink-muted">
            {r.rules.map((rule, i) => (
              <li key={i}>{rule}</li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
