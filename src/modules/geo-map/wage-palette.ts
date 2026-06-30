import type { Zone } from "~/server/tools/geo-map/types";

export const ZONE_COLORS: Record<Zone, string> = {
  I: "#3b2f8c",   // highest wage — deep lavender
  II: "#5e6ad2",
  III: "#8e97e6",
  IV: "#c7ccf3",  // lowest wage — pale
};

export function zoneColor(zone: Zone | null): string {
  return zone ? ZONE_COLORS[zone] : "#cccccc";
}
