import { describe, it, expect } from "vitest";
import { RawFilesSchema } from "~/server/tools/master-data/types";

describe("RawFilesSchema", () => {
  it("accepts partial uploads (raw CSV strings)", () => {
    const r = RawFilesSchema.parse({ sales: "a,b\n1,2", aliases: "x,y\n1,2" });
    expect(r.sales).toContain("a,b");
    expect(r.production).toBeUndefined();
  });
});
