import simplify from "@turf/simplify";
import type { CommuneFeature } from "./enrich";

export const DEFAULT_TOLERANCE = 0.001;

export function simplifyFeature(f: CommuneFeature, tolerance = DEFAULT_TOLERANCE): CommuneFeature {
  // turf mutates a deep clone; keep our exact property shape.
  const simplified = simplify(
    { type: "Feature", properties: {}, geometry: f.geometry } as never,
    { tolerance, highQuality: false, mutate: false },
  ) as { geometry: CommuneFeature["geometry"] };
  return { type: "Feature", properties: f.properties, geometry: simplified.geometry };
}
