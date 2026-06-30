export type ToolStatus = "live" | "coming-soon";

export type ToolDef = {
  id: string;
  name: string;
  description: string;
  icon: string; // lucide icon name
  route: string;
  status: ToolStatus;
};

export const TOOLS: ToolDef[] = [
  {
    id: "master-data",
    name: "Master Data Cleaner",
    description:
      "Turn messy Sales / Material / Production exports into trusted master data.",
    icon: "Database",
    route: "/master-data",
    status: "live",
  },
  {
    id: "geo-map",
    name: "Geo Wage Map",
    description:
      "Interactive map of Vietnam commune minimum wages and population.",
    icon: "Map",
    route: "/geo-map",
    status: "coming-soon",
  },
];

export function getTool(id: string): ToolDef | undefined {
  return TOOLS.find((t) => t.id === id);
}
