import { describe, it, expect } from "vitest";
import { buildCustomerResolver } from "~/server/tools/master-data/resolve-customer";

const aliases = [
  { canonical_customer: "Walmart", alias: "Wal-Mart" },
  { canonical_customer: "Walmart", alias: "WALMART INC" },
  { canonical_customer: "Costco", alias: "Kirkland Costco" },
  { canonical_customer: "Target", alias: "TGT USA" },
  { canonical_customer: "MLB", alias: "M.L.B" },
];

describe("buildCustomerResolver", () => {
  const { master, resolve } = buildCustomerResolver(aliases);

  it("assigns deterministic CUST ids ordered by canonical name", () => {
    expect(master.map((m) => `${m.master_id}:${m.canonical_customer}`)).toEqual([
      "CUST-0001:Costco", "CUST-0002:MLB", "CUST-0003:Target", "CUST-0004:Walmart",
    ]);
  });
  it("exact alias = confidence 1.0", () => {
    const r = resolve("Wal-Mart");
    expect(r.canonical).toBe("Walmart");
    expect(r.rule).toBe("exact_alias");
    expect(r.confidence).toBe(1);
    expect(r.masterId).toBe("CUST-0004");
  });
  it("case/space-insensitive = normalized_code 0.95", () => {
    expect(resolve("WAL-MART").rule).toBe("normalized_code");
    expect(resolve("WAL-MART").canonical).toBe("Walmart");
    expect(resolve("kirkland   costco").canonical).toBe("Costco");
    expect(resolve("tgt usa").canonical).toBe("Target");
    expect(resolve("m.l.b").canonical).toBe("MLB");
  });
  it("unknown = unmatched 0.0", () => {
    const r = resolve("Some Random Buyer");
    expect(r.rule).toBe("unmatched");
    expect(r.confidence).toBe(0);
    expect(r.masterId).toBeNull();
  });
});
