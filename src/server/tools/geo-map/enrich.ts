import type { CommuneFile, CommuneRaw, CommuneMatch, CommuneFeatureProps } from "./types";

export type CommuneFeature = {
  type: "Feature";
  properties: CommuneFeatureProps;
  geometry: { type: "MultiPolygon"; coordinates: number[][][][] };
};

export function toFeature(ward: CommuneRaw, file: CommuneFile, match: CommuneMatch): CommuneFeature {
  return {
    type: "Feature",
    properties: {
      communeId: ward.id,
      name: ward.name,
      province: file.provinceName,
      provinceId: file.provinceId,
      zone: match.zone,
      wageMonthly: match.wageMonthly,
      population: ward.population,
      density: ward.density,
      area: ward.area,
      matchMethod: match.matchMethod,
    },
    geometry: { type: "MultiPolygon", coordinates: ward.polygons },
  };
}

export function enrichCommunes(files: CommuneFile[], matches: CommuneMatch[]): CommuneFeature[] {
  const byId = new Map(matches.map((m) => [m.communeId, m]));
  const out: CommuneFeature[] = [];
  for (const file of files) {
    for (const ward of file.wards) {
      const m = byId.get(ward.id);
      if (m) out.push(toFeature(ward, file, m));
    }
  }
  return out;
}
