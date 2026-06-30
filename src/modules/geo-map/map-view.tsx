"use client";
import { useEffect, useMemo, useState } from "react";
import { MapContainer, TileLayer, GeoJSON } from "react-leaflet";
import type { FeatureCollection, Feature, Geometry } from "geojson";
import type { Layer } from "leaflet";
import { zoneColor } from "./wage-palette";
import { Legend } from "./legend";
import type { CommuneFeatureProps } from "~/server/tools/geo-map/types";

type FC = FeatureCollection<Geometry, CommuneFeatureProps>;

function popColor(pop: number): string {
  // pale -> strong green by population bucket
  if (pop > 100000) return "#14532d";
  if (pop > 50000) return "#15803d";
  if (pop > 20000) return "#4ade80";
  if (pop > 5000) return "#bbf7d0";
  return "#f0fdf4";
}

export function MapView() {
  const [data, setData] = useState<FC | null>(null);
  const [mode, setMode] = useState<"wage" | "population">("wage");
  const [fetchError, setFetchError] = useState<string | null>(null);

  useEffect(() => {
    void fetch("/geo/communes.geojson")
      .then((r) => {
        if (!r.ok) throw new Error(`Failed to load map data (${r.status})`);
        return r.json();
      })
      .then((d: FC) => setData(d))
      .catch((err: unknown) => {
        setFetchError(err instanceof Error ? err.message : "Failed to load map data");
      });
  }, []);

  const style = useMemo(
    () =>
      (feature?: Feature<Geometry, CommuneFeatureProps>) => {
        if (!feature?.properties) return {};
        const p = feature.properties;
        const fill = mode === "wage" ? zoneColor(p.zone) : popColor(p.population);
        return { fillColor: fill, color: "#ffffff", weight: 0.3, fillOpacity: 0.75 };
      },
    [mode],
  );

  const onEach = useMemo(
    () =>
      (feature: Feature<Geometry, CommuneFeatureProps>, layer: Layer) => {
        const p = feature.properties;
        const wage = p.wageMonthly ? p.wageMonthly.toLocaleString("vi-VN") + " đ" : "—";
        layer.bindTooltip(
          `<strong>${p.name}</strong><br/>${p.province}<br/>Vùng ${p.zone ?? "?"} · ${wage}<br/>Dân số: ${p.population != null ? p.population.toLocaleString("vi-VN") : "—"}`,
          { sticky: true },
        );
      },
    [],
  );

  if (fetchError) {
    return (
      <div className="absolute inset-0 flex items-center justify-center">
        <div className="rounded-md border border-red-300 bg-red-50 px-6 py-4 text-sm text-red-700">
          <strong>Map data unavailable</strong>
          <br />
          <span className="text-ink-muted">{fetchError}</span>
        </div>
      </div>
    );
  }

  return (
    <div className="absolute inset-0">
      <div className="absolute right-3 top-3 z-[1000] flex gap-2 rounded-md bg-canvas/90 p-1 shadow">
        <button
          className={`rounded px-3 py-1 text-sm ${mode === "wage" ? "bg-primary text-primary-foreground" : "text-ink-muted"}`}
          onClick={() => setMode("wage")}
        >
          Wage
        </button>
        <button
          className={`rounded px-3 py-1 text-sm ${mode === "population" ? "bg-primary text-primary-foreground" : "text-ink-muted"}`}
          onClick={() => setMode("population")}
        >
          Population
        </button>
      </div>
      <MapContainer
        center={[16.0, 107.5]}
        zoom={6}
        preferCanvas
        style={{ height: "100%", width: "100%" }}
      >
        <TileLayer
          attribution="&copy; OpenStreetMap"
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {data && (
          <GeoJSON
            key={mode}
            data={data}
            style={style as never}
            onEachFeature={onEach as never}
          />
        )}
      </MapContainer>
      <Legend mode={mode} />
    </div>
  );
}
