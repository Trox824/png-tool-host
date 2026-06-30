import { describe, it, expect } from "vitest";
import { dedupeByKey } from "~/server/tools/master-data/dedupe";

describe("dedupeByKey", () => {
  it("keeps first, returns later occurrences as duplicates (sales SO ids)", () => {
    const rows = [
      { id: "SO-009", v: "a" }, { id: "SO-033", v: "b" }, { id: "SO-039", v: "c" },
      { id: "SO-048", v: "d" },
      { id: "SO-009", v: "a2" }, { id: "SO-033", v: "b2" }, { id: "SO-039", v: "c2" },
      { id: "SO-048", v: "d2" },
    ];
    const { kept, duplicates } = dedupeByKey(rows, (r) => r.id);
    expect(kept).toHaveLength(4);
    expect(duplicates.map((d) => d.id).sort()).toEqual(["SO-009", "SO-033", "SO-039", "SO-048"]);
    expect(kept.find((k) => k.id === "SO-009")?.v).toBe("a");
  });
});
