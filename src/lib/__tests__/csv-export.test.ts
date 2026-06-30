import { describe, it, expect } from "vitest";
import { toCsv } from "~/lib/csv-export";

describe("toCsv", () => {
  it("quotes values containing commas and renders headers", () => {
    const csv = toCsv([{ a: "x,y", b: 2 }, { a: "z", b: null }]);
    expect(csv.split("\n")[0]).toBe("a,b");
    expect(csv).toContain('"x,y",2');
    expect(csv).toContain("z,");
  });
});
