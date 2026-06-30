import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { appRouter } from "~/server/api/root";
import { createCallerFactory } from "~/server/api/trpc";

const DIR = "/Users/tuanhungnguyen/Desktop/png-test /png_live_test/data";
const read = (f: string) => readFileSync(`${DIR}/${f}`, "utf8");

describe("masterData.process", () => {
  it("returns a pipeline result", async () => {
    const caller = createCallerFactory(appRouter)({ headers: new Headers() } as never);
    const res = await caller.masterData.process({
      sales: read("sales_orders.csv"),
      production: read("production_orders.csv"),
      material: read("material_purchases.csv"),
      aliases: read("buyer_aliases.csv"),
    });
    expect(res.masterCustomer.length).toBe(6);
    expect(res.factSales.length).toBeGreaterThan(0);
  });
});
