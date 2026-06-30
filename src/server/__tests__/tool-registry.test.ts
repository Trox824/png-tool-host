import { describe, it, expect } from "vitest";
import { TOOLS, getTool } from "~/server/tool-registry";

describe("tool-registry", () => {
  it("registers master-data as live and geo-map as coming-soon", () => {
    expect(getTool("master-data")?.status).toBe("live");
    expect(getTool("geo-map")?.status).toBe("coming-soon");
  });

  it("every tool has a unique route starting with /", () => {
    const routes = TOOLS.map((t) => t.route);
    expect(new Set(routes).size).toBe(routes.length);
    for (const r of routes) expect(r.startsWith("/")).toBe(true);
  });
});
