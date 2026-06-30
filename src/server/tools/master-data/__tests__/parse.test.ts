import { describe, it, expect } from "vitest";
import { parseCsv, detectRole } from "~/server/tools/master-data/parse";

describe("parseCsv", () => {
  it("parses headers + quoted commas", () => {
    const rows = parseCsv('a,b\n"1,000",2\n');
    expect(rows[0]).toEqual({ a: "1,000", b: "2" });
  });
});

describe("detectRole", () => {
  it("detects each file role from headers", () => {
    expect(detectRole(["sales_order_no", "buyer_name", "style_code"])).toBe("sales");
    expect(detectRole(["prod_order_no", "buyer", "style_ref"])).toBe("production");
    expect(detectRole(["material_po_no", "material_code", "related_style"])).toBe("material");
    expect(detectRole(["canonical_customer", "alias"])).toBe("aliases");
    expect(detectRole(["foo", "bar"])).toBeNull();
  });
});
