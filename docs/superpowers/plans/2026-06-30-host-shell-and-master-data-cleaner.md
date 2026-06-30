# Host Shell + Master Data Cleaner Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a Next.js tool-host app with a shared Linear-styled shell and Tool #1, the Master Data Cleaner: upload the three PNG island CSVs + buyer aliases, run a pure-TypeScript entity-resolution pipeline, view master tables / crosswalk / cleaned facts / review queue in TanStack tables, and download the full `output/` bundle as a ZIP.

**Architecture:** Single Next.js App-Router app, three strictly-isolated layers — pure engine (`src/server/tools/master-data/*`, no I/O, fully unit-tested) ← thin tRPC adapter (`src/server/api/routers/master-data.ts`) ← UI that only renders results. A `tool-registry.ts` drives the sidebar + home directory so Tool #2 (Geo Map) plugs in with zero edits to Tool #1.

**Tech Stack:** pnpm · Next.js (App Router) · React 19 · tRPC v11 · Zod · Tailwind v4 (CSS `@theme`, no JS config) · TanStack Query v5 · TanStack Table v8 · shadcn/ui (new-york, neutral) · lucide-react · sonner · papaparse · jszip · vitest.

## Global Constraints

- Package manager: **pnpm** only (no npm/yarn lockfiles).
- **Next.js App Router**, **React 19**. No Pages Router.
- **tRPC** is the only API layer. **No separate backend, no Prisma, no database, no auth.**
- **Tailwind v4** configured via CSS `@theme` in `app/globals.css`. **No `tailwind.config.js`.**
- UI components: **shadcn/ui new-york style, base color neutral**, icon library **lucide**.
- Tables: **TanStack Table v8** via the shared `DataTable` ported from ezOTA.
- Test runner: **vitest**. Engine functions are pure and unit-tested in isolation.
- Visual layer copied from ezOTA at `/Users/tuanhungnguyen/Desktop/ezota/apps/web` (Linear tokens in `app/globals.css`, `data-table.tsx`, `status-badge.tsx`, `page-header.tsx`).
- Repo root: `/Users/tuanhungnguyen/Desktop/png-test /png-tool-host` (note the trailing space in `png-test `). Always quote paths.
- Sample data for integration tests: `/Users/tuanhungnguyen/Desktop/png-test /png_live_test/data/` (`sales_orders.csv`, `production_orders.csv`, `material_purchases.csv`, `buyer_aliases.csv`).
- Master id formats: customers `CUST-0001`, styles `STYLE-0001`, materials `MAT-0001` (4-digit zero-pad, deterministic order).
- Confidence rules: `exact_alias` 1.00, `normalized_code` 0.95, `po_prefix` 0.90, `fuzzy_token` 0.60–0.85, `unmatched` 0.00. Auto-accept ≥ 0.90; **< 0.80 → human review**.
- The pipeline **never throws on dirty data** — bad rows are quarantined to the review queue, never dropped.

---

### Task 1: Scaffold the Next.js app + vitest

**Files:**
- Create: whole app skeleton under repo root (via `create-t3-app`)
- Create: `vitest.config.ts`
- Modify: `package.json` (scripts), `.gitignore` (already present)

**Interfaces:**
- Consumes: nothing.
- Produces: a runnable `pnpm dev` app; `pnpm test` runs vitest; path alias `~/*` → `src/*`.

- [ ] **Step 1: Scaffold with `pnpm create t3-app@latest` into the existing repo**

The repo already has `.git`, `README.md`, `.gitignore`, `docs/`. Scaffold into a temp dir then move files in (create-t3-app refuses a non-empty dir). Run the command **interactively** (no flags) so you answer each prompt explicitly:

```bash
cd "/Users/tuanhungnguyen/Desktop/png-test "
pnpm create t3-app@latest png-tool-host-scaffold
```

Answer the interactive prompts **exactly** as follows:

| Prompt | Answer |
| --- | --- |
| Will you be using TypeScript or JavaScript? | **TypeScript** |
| Will you be using Tailwind CSS for styling? | **Yes** |
| Would you like to use tRPC? | **Yes** |
| What authentication provider would you like to use? | **None** (NextAuth = none) |
| What database ORM would you like to use? | **None** (no Prisma, no Drizzle) |
| Would you like to use Next.js App Router? | **Yes** |
| Would you like to use ESLint and Prettier or Biome? | **ESLint/Prettier** |
| What import alias would you like to use? | **`~/`** (accept the default — do NOT change it) |
| Should we initialize a Git repository? | **No** |
| Should we run 'pnpm install' for you? | **No** |

Then move the generated files into the real repo (keep existing `.git`/`README.md`/`docs/`):

```bash
SCAFFOLD="/Users/tuanhungnguyen/Desktop/png-test /png-tool-host-scaffold"
DEST="/Users/tuanhungnguyen/Desktop/png-test /png-tool-host"
rsync -a --exclude '.git' --exclude 'README.md' "$SCAFFOLD"/ "$DEST"/
rm -rf "$SCAFFOLD"
cd "$DEST"
```

The chosen import alias is **`~/` → `src/*`** (T3 default). Every import in this plan uses `~/...` accordingly.

- [ ] **Step 1b: Remove unused generated files**

create-t3-app ships an example tRPC `post` router (wired into the root router) and example UI. Remove them so the tree is clean:

```bash
cd "/Users/tuanhungnguyen/Desktop/png-test /png-tool-host"
rm -f src/server/api/routers/post.ts
rm -rf src/app/_components
```

Then edit `src/server/api/root.ts` to drop the `post` import + entry, leaving an empty router (later tasks add `masterData`):

```ts
import { createTRPCRouter, createCallerFactory } from "~/server/api/trpc";

export const appRouter = createTRPCRouter({});
export type AppRouter = typeof appRouter;
export const createCaller = createCallerFactory(appRouter);
```

Keep `src/env.js` as generated — `next.config.js` imports it and it is harmless with no DB vars. If `src/app/page.tsx` imports removed example components, reduce it to a minimal placeholder (Task 2 Step 5 / Task 3 Step 6 replace it anyway).

- [ ] **Step 2: Install deps + add libraries**

```bash
cd "/Users/tuanhungnguyen/Desktop/png-test /png-tool-host"
pnpm install
pnpm add @tanstack/react-table papaparse jszip sonner lucide-react class-variance-authority clsx tailwind-merge
pnpm add -D vitest @vitejs/plugin-react jsdom @types/papaparse
```

- [ ] **Step 3: Add vitest config**

Create `vitest.config.ts`:

```ts
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { "~": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    environment: "node",
    globals: true,
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
  },
});
```

- [ ] **Step 4: Add test script + a smoke test**

In `package.json` `scripts`, add: `"test": "vitest run"`, `"test:watch": "vitest"`.

Create `src/server/tools/master-data/__tests__/smoke.test.ts`:

```ts
import { describe, it, expect } from "vitest";

describe("smoke", () => {
  it("runs", () => {
    expect(1 + 1).toBe(2);
  });
});
```

- [ ] **Step 5: Verify build + test**

```bash
pnpm test
# Expected: 1 passed (smoke)
pnpm build
# Expected: Next build completes (default T3 home page)
```

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "chore: scaffold next app-router + trpc + tailwind + vitest"
```

---

### Task 2: Port the ezOTA design system (Linear tokens + base UI + DataTable)

**Files:**
- Modify: `src/app/globals.css` (replace with ezOTA Linear tokens)
- Create: `components.json`, `src/lib/utils.ts`
- Create: `src/components/ui/{button,input,table,tabs,badge,card,select,dropdown-menu,skeleton}.tsx`
- Create: `src/components/shared/data-table.tsx`, `src/components/shared/table-skeleton.tsx`, `src/components/shared/status-badge.tsx`, `src/components/shared/page-header.tsx`

**Interfaces:**
- Consumes: nothing.
- Produces: `DataTable<TData, TValue>({ columns, data, searchPlaceholder?, pageSize?, emptyMessage? })`; `StatusBadge({ tone, children })`; `PageHeader({ title, description? })`; Tailwind classes `bg-canvas`, `bg-surface-1`, `text-ink`, `text-ink-subtle`, `border-hairline`, `text-lavender`.

- [ ] **Step 1: Copy globals.css Linear tokens**

Overwrite `src/app/globals.css` with the contents of `/Users/tuanhungnguyen/Desktop/ezota/apps/web/app/globals.css` (the full `@theme inline` + `:root` + `.dark` token blocks). Remove `@import 'tw-animate-css';` if that package is not installed, or `pnpm add -D tw-animate-css`. Keep the `@layer base` block. Remove the `overflow: hidden` on `html, body` if it conflicts with page scroll — set `height: 100%` instead of `100vh` to allow the app shell to scroll.

- [ ] **Step 2: Add shadcn config + utils**

Create `components.json` (copy from `/Users/tuanhungnguyen/Desktop/ezota/apps/web/components.json`, but set `"aliases.components": "~/components"`, `"utils": "~/lib/utils"`, `"ui": "~/components/ui"`).

Create `src/lib/utils.ts`:

```ts
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
```

- [ ] **Step 3: Generate base shadcn components**

```bash
cd "/Users/tuanhungnguyen/Desktop/png-test /png-tool-host"
pnpm dlx shadcn@latest add button input table tabs badge card select dropdown-menu skeleton
# new-york style, neutral base (reads components.json). Accept overwrites.
```

- [ ] **Step 4: Port the shared DataTable + helpers**

Copy `/Users/tuanhungnguyen/Desktop/ezota/apps/web/src/components/shared/data-table.tsx` to `src/components/shared/data-table.tsx`. Fix imports: change `~/src/components/...` to `~/components/...`. Replace Vietnamese default strings with English: `emptyMessage = "No data"`, `"Trang"`→`"Page"`, `"Trước"`→`"Prev"`, `"Sau"`→`"Next"`, aria labels `"Thu gọn"/"Mở rộng"`→`"Collapse"/"Expand"`.

Copy `table-skeleton.tsx` from the same ezOTA folder (fix imports). Create `src/components/shared/status-badge.tsx`:

```tsx
import { Badge } from "~/components/ui/badge";
import { cn } from "~/lib/utils";

type Tone = "success" | "warning" | "danger" | "info" | "neutral";

const toneClass: Record<Tone, string> = {
  success: "bg-success/15 text-success border-success/30",
  warning: "bg-warning/15 text-warning border-warning/30",
  danger: "bg-destructive/15 text-destructive border-destructive/30",
  info: "bg-info/15 text-info border-info/30",
  neutral: "bg-surface-2 text-ink-subtle border-hairline",
};

export function StatusBadge({ tone = "neutral", children }: { tone?: Tone; children: React.ReactNode }) {
  return <Badge variant="outline" className={cn("font-medium", toneClass[tone])}>{children}</Badge>;
}
```

Create `src/components/shared/page-header.tsx`:

```tsx
export function PageHeader({ title, description }: { title: string; description?: string }) {
  return (
    <div className="flex flex-col gap-1">
      <h1 className="text-2xl font-semibold text-ink">{title}</h1>
      {description && <p className="text-sm text-ink-subtle">{description}</p>}
    </div>
  );
}
```

- [ ] **Step 5: Verify dev render**

Temporarily edit `src/app/page.tsx` to render `<PageHeader title="PNG Tool Host" description="It works" />` inside a `<main className="bg-canvas text-ink min-h-screen p-8">`.

```bash
pnpm dev
# Visit http://localhost:3000 — expect white Linear canvas, dark ink heading, no console errors.
```

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "feat: port ezota linear design system + shared DataTable"
```

---

### Task 3: Tool registry + host shell (sidebar + home directory)

**Files:**
- Create: `src/server/tool-registry.ts`
- Create: `src/components/shared/app-sidebar.tsx`
- Create: `src/app/layout.tsx` (modify generated one), `src/app/(host)/page.tsx`
- Test: `src/server/__tests__/tool-registry.test.ts`

**Interfaces:**
- Consumes: nothing.
- Produces: `type ToolStatus = "live" | "coming-soon"`; `type ToolDef = { id: string; name: string; description: string; icon: string; route: string; status: ToolStatus }`; `export const TOOLS: ToolDef[]`; `export function getTool(id: string): ToolDef | undefined`.

- [ ] **Step 1: Write the failing test**

Create `src/server/__tests__/tool-registry.test.ts`:

```ts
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
```

- [ ] **Step 2: Run test to verify it fails**

```bash
pnpm test src/server/__tests__/tool-registry.test.ts
# Expected: FAIL — cannot find module "~/server/tool-registry"
```

- [ ] **Step 3: Implement the registry**

Create `src/server/tool-registry.ts`:

```ts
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
    description: "Turn messy Sales / Material / Production exports into trusted master data.",
    icon: "Database",
    route: "/master-data",
    status: "live",
  },
  {
    id: "geo-map",
    name: "Geo Wage Map",
    description: "Interactive map of Vietnam commune minimum wages and population.",
    icon: "Map",
    route: "/geo-map",
    status: "coming-soon",
  },
];

export function getTool(id: string): ToolDef | undefined {
  return TOOLS.find((t) => t.id === id);
}
```

- [ ] **Step 4: Run test to verify it passes**

```bash
pnpm test src/server/__tests__/tool-registry.test.ts
# Expected: PASS (2 tests)
```

- [ ] **Step 5: Build the sidebar + layout from the registry**

Create `src/components/shared/app-sidebar.tsx` (client component): map `TOOLS` to nav links using lucide icons resolved by name (`import * as Icons from "lucide-react"`), highlight the active route via `usePathname()`, and render `coming-soon` items disabled with a muted "Soon" `StatusBadge`. Include an app title row "PNG Tool Host".

```tsx
"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import * as Icons from "lucide-react";
import { TOOLS } from "~/server/tool-registry";
import { StatusBadge } from "~/components/shared/status-badge";
import { cn } from "~/lib/utils";

export function AppSidebar() {
  const pathname = usePathname();
  return (
    <aside className="flex w-64 shrink-0 flex-col gap-1 border-r border-hairline bg-surface-1 p-3">
      <Link href="/" className="mb-3 px-2 py-1 text-sm font-semibold text-ink">PNG Tool Host</Link>
      {TOOLS.map((t) => {
        const Icon = (Icons[t.icon as keyof typeof Icons] ?? Icons.Box) as Icons.LucideIcon;
        const active = pathname.startsWith(t.route);
        const disabled = t.status === "coming-soon";
        const inner = (
          <span className={cn(
            "flex items-center gap-2 rounded-md px-2 py-1.5 text-sm",
            active ? "bg-surface-3 text-ink" : "text-ink-subtle hover:bg-surface-2 hover:text-ink",
            disabled && "pointer-events-none opacity-60",
          )}>
            <Icon className="h-4 w-4" /> {t.name}
            {disabled && <span className="ml-auto"><StatusBadge tone="neutral">Soon</StatusBadge></span>}
          </span>
        );
        return disabled ? <div key={t.id}>{inner}</div> : <Link key={t.id} href={t.route}>{inner}</Link>;
      })}
    </aside>
  );
}
```

Modify `src/app/layout.tsx`: keep the T3 `TRPCReactProvider`, wrap children in a flex row `<div className="flex h-screen bg-canvas text-ink"><AppSidebar /><main className="min-h-0 flex-1 overflow-auto p-8">{children}</main></div>`, and add `<Toaster />` from sonner.

- [ ] **Step 6: Build the host home directory page**

Replace `src/app/page.tsx` with a server component at `src/app/(host)/page.tsx` (delete the old `src/app/page.tsx`) that renders `PageHeader` + a grid of `Card`s, one per `TOOLS` entry, linking live tools and showing a "Coming soon" state otherwise.

- [ ] **Step 7: Verify**

```bash
pnpm test src/server/__tests__/tool-registry.test.ts   # PASS
pnpm dev   # Sidebar shows both tools; home shows two cards; Geo Map disabled.
```

- [ ] **Step 8: Commit**

```bash
git add -A
git commit -m "feat: tool registry + linear sidebar shell + home directory"
```

---

### Task 4: Engine types + Zod schemas

**Files:**
- Create: `src/server/tools/master-data/types.ts`
- Test: `src/server/tools/master-data/__tests__/types.test.ts`

**Interfaces:**
- Consumes: nothing.
- Produces (all imported by later tasks):
  - `type SourceSystem = "sales" | "material" | "production"`
  - `type EntityType = "customer" | "style" | "material"`
  - `type MatchRule = "exact_alias" | "normalized_code" | "po_prefix" | "fuzzy_token" | "unmatched"`
  - `type EntityMatch = { canonical: string | null; masterId: string | null; rule: MatchRule; confidence: number; notes?: string }`
  - `type NormalizedDate = { iso: string | null; ambiguous: boolean; invalid: boolean }`
  - `type CrosswalkRow = { source_system: SourceSystem; source_record_id: string; entity_type: EntityType; raw_key: string; master_id: string; match_rule: MatchRule; confidence: number; notes: string }`
  - `type RawRows = Record<string, string>[]`
  - `const RawFilesSchema` (zod) with optional `sales`, `material`, `production`, `aliases` string fields, each = raw CSV text
  - `type PipelineResult = { masterCustomer; masterStyle; masterMaterial; crosswalk; factSales; factMaterial; factProduction; reviewQueue; dqReport }` (table row shapes filled by later tasks; declare the named row types here)

- [ ] **Step 1: Write the failing test**

```ts
import { describe, it, expect } from "vitest";
import { RawFilesSchema } from "~/server/tools/master-data/types";

describe("RawFilesSchema", () => {
  it("accepts partial uploads (raw CSV strings)", () => {
    const r = RawFilesSchema.parse({ sales: "a,b\n1,2", aliases: "x,y\n1,2" });
    expect(r.sales).toContain("a,b");
    expect(r.production).toBeUndefined();
  });
});
```

- [ ] **Step 2: Run to verify fail**

```bash
pnpm test src/server/tools/master-data/__tests__/types.test.ts
# Expected: FAIL — cannot find module
```

- [ ] **Step 3: Implement types.ts**

```ts
import { z } from "zod";

export type SourceSystem = "sales" | "material" | "production";
export type EntityType = "customer" | "style" | "material";
export type MatchRule =
  | "exact_alias" | "normalized_code" | "po_prefix" | "fuzzy_token" | "unmatched";

export type EntityMatch = {
  canonical: string | null;
  masterId: string | null;
  rule: MatchRule;
  confidence: number;
  notes?: string;
};

export type NormalizedDate = { iso: string | null; ambiguous: boolean; invalid: boolean };

export type CrosswalkRow = {
  source_system: SourceSystem;
  source_record_id: string;
  entity_type: EntityType;
  raw_key: string;
  master_id: string;
  match_rule: MatchRule;
  confidence: number;
  notes: string;
};

export type RawRows = Record<string, string>[];

export const RawFilesSchema = z.object({
  sales: z.string().optional(),
  material: z.string().optional(),
  production: z.string().optional(),
  aliases: z.string().optional(),
});
export type RawFiles = z.infer<typeof RawFilesSchema>;

export type MasterCustomerRow = { master_id: string; canonical_customer: string };
export type MasterStyleRow = { master_id: string; canonical_style: string };
export type MasterMaterialRow = { master_id: string; canonical_code: string; material_desc: string };

export type FactSalesRow = {
  sales_order_no: string; customer_id: string | null; style_id: string | null;
  order_key: string | null; order_qty: number | null; unit_price: number | null;
  currency: string | null; order_date: string | null; ship_date: string | null;
  status: string | null; min_confidence: number;
};
export type FactProductionRow = {
  prod_order_no: string; customer_id: string | null; style_id: string | null;
  order_key: string | null; line: string | null; planned_qty: number | null;
  actual_qty: number | null; start_date: string | null; finish_date: string | null;
  status: string | null; min_confidence: number;
};
export type FactMaterialRow = {
  material_po_no: string; material_id: string | null; style_id: string | null;
  customer_id: string | null; order_key: string | null; qty: number | null;
  unit_cost: number | null; currency: string | null; uom: string | null;
  color: string | null; order_date: string | null; min_confidence: number;
};

export type ReviewRow = {
  source_system: SourceSystem; source_record_id: string; reason: string;
  field: string; raw_value: string; confidence: number;
};

export type PipelineResult = {
  masterCustomer: MasterCustomerRow[];
  masterStyle: MasterStyleRow[];
  masterMaterial: MasterMaterialRow[];
  crosswalk: CrosswalkRow[];
  factSales: FactSalesRow[];
  factProduction: FactProductionRow[];
  factMaterial: FactMaterialRow[];
  reviewQueue: ReviewRow[];
  dqReportMarkdown: string;
  dqStats: Record<string, number>;
};
```

- [ ] **Step 4: Run to verify pass**

```bash
pnpm test src/server/tools/master-data/__tests__/types.test.ts
# Expected: PASS
```

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat: master-data engine types + zod schemas"
```

---

### Task 5: Value normalization (`normalize.ts`)

**Files:**
- Create: `src/server/tools/master-data/normalize.ts`
- Test: `src/server/tools/master-data/__tests__/normalize.test.ts`

**Interfaces:**
- Consumes: `NormalizedDate` from `types.ts`.
- Produces:
  - `normalizeQuantity(raw: string | null | undefined): number | null`
  - `normalizePrice(raw: string | null | undefined): number | null`
  - `normalizeCurrency(raw: string | null | undefined): string | null`
  - `normalizeDate(raw: string | null | undefined, monthFirstDefault?: boolean): NormalizedDate`
  - `normalizeText(raw: string | null | undefined): string`
  - `normalizeStatus(raw: string | null | undefined): string | null`
  - `normalizeLine(raw: string | null | undefined): string | null`
  - `normalizeUom(raw: string | null | undefined): string | null`

- [ ] **Step 1: Write the failing tests (one describe per rule, spec fixtures)**

```ts
import { describe, it, expect } from "vitest";
import {
  normalizeQuantity, normalizePrice, normalizeCurrency, normalizeDate,
  normalizeText, normalizeStatus, normalizeLine, normalizeUom,
} from "~/server/tools/master-data/normalize";

describe("normalizeQuantity", () => {
  it("strips thousands commas, units, spaces, .0", () => {
    expect(normalizeQuantity("2,400")).toBe(2400);
    expect(normalizeQuantity("12,000")).toBe(12000);
    expect(normalizeQuantity("12000 pcs")).toBe(12000);
    expect(normalizeQuantity(" 5000 ")).toBe(5000);
    expect(normalizeQuantity("8000.0")).toBe(8000);
    expect(normalizeQuantity("8000")).toBe(8000);
  });
  it("keeps blank as null and 0 as 0", () => {
    expect(normalizeQuantity("")).toBeNull();
    expect(normalizeQuantity(undefined)).toBeNull();
    expect(normalizeQuantity("0")).toBe(0);
  });
});

describe("normalizePrice", () => {
  it("comma+2 digits = decimal, dot passes through", () => {
    expect(normalizePrice("3,25")).toBeCloseTo(3.25);
    expect(normalizePrice("1,20")).toBeCloseTo(1.2);
    expect(normalizePrice("3.25")).toBeCloseTo(3.25);
    expect(normalizePrice("4.10")).toBeCloseTo(4.1);
  });
  it("comma+3 digits = thousands separator", () => {
    expect(normalizePrice("1,200")).toBeCloseTo(1200);
  });
  it("blank = null", () => { expect(normalizePrice("")).toBeNull(); });
});

describe("normalizeCurrency", () => {
  it("uppercases", () => {
    expect(normalizeCurrency("usd")).toBe("USD");
    expect(normalizeCurrency("USD")).toBe("USD");
    expect(normalizeCurrency("")).toBeNull();
  });
});

describe("normalizeDate", () => {
  it("parses the format zoo to ISO", () => {
    expect(normalizeDate("2025-05-08").iso).toBe("2025-05-08");
    expect(normalizeDate("2025/04/23").iso).toBe("2025-04-23");
    expect(normalizeDate("2025.10.22").iso).toBe("2025-10-22");
    expect(normalizeDate("23-Jun-25").iso).toBe("2025-06-23");
    expect(normalizeDate("18/05/2025").iso).toBe("2025-05-18"); // D/M (18 > 12)
    expect(normalizeDate("1/22/2025").iso).toBe("2025-01-22");  // M/D (22 > 12)
  });
  it("flags ambiguous slash dates", () => {
    const d = normalizeDate("4/12/2025");
    expect(d.ambiguous).toBe(true);
    expect(d.iso).not.toBeNull();
  });
  it("blank = null, junk = invalid", () => {
    expect(normalizeDate("").iso).toBeNull();
    expect(normalizeDate("not a date").invalid).toBe(true);
  });
});

describe("normalizeText", () => {
  it("lowercases, collapses ws, strips Vietnamese diacritics", () => {
    expect(normalizeText("  Dệt   May  Hà Nội ")).toBe("det may ha noi");
    expect(normalizeText("Mét")).toBe("met");
  });
});

describe("normalizeStatus", () => {
  it("title-cases to canonical", () => {
    expect(normalizeStatus("CONFIRMED")).toBe("Confirmed");
    expect(normalizeStatus("in progress")).toBe("In Progress");
  });
});

describe("normalizeLine", () => {
  it("normalizes L#/Line #/line# to L#", () => {
    expect(normalizeLine("L2")).toBe("L2");
    expect(normalizeLine("line2")).toBe("L2");
    expect(normalizeLine("Line 1")).toBe("L1");
  });
});

describe("normalizeUom", () => {
  it("maps Mét/meter/m to m", () => {
    expect(normalizeUom("Mét")).toBe("m");
    expect(normalizeUom("meter")).toBe("m");
    expect(normalizeUom("kg")).toBe("kg");
  });
});
```

- [ ] **Step 2: Run to verify fail**

```bash
pnpm test src/server/tools/master-data/__tests__/normalize.test.ts
# Expected: FAIL — module not found
```

- [ ] **Step 3: Implement normalize.ts**

```ts
import type { NormalizedDate } from "./types";

const blank = (s: string | null | undefined) => s == null || s.trim() === "";

export function normalizeText(raw: string | null | undefined): string {
  if (raw == null) return "";
  return raw
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d").replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeQuantity(raw: string | null | undefined): number | null {
  if (blank(raw)) return null;
  const cleaned = raw!.trim().replace(/,/g, "").replace(/pcs/gi, "").trim();
  const n = Number(cleaned);
  return Number.isFinite(n) ? Math.round(n) : null;
}

export function normalizePrice(raw: string | null | undefined): number | null {
  if (blank(raw)) return null;
  let s = raw!.trim();
  if (s.includes(",") && !s.includes(".")) {
    const [, frac] = s.split(",");
    s = frac && frac.length === 2 ? s.replace(",", ".") : s.replace(/,/g, "");
  } else {
    s = s.replace(/,/g, "");
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export function normalizeCurrency(raw: string | null | undefined): string | null {
  if (blank(raw)) return null;
  return raw!.trim().toUpperCase();
}

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
};
const iso = (y: number, m: number, d: number) =>
  `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
const valid = (y: number, m: number, d: number) => m >= 1 && m <= 12 && d >= 1 && d <= 31;

export function normalizeDate(
  raw: string | null | undefined,
  monthFirstDefault = false,
): NormalizedDate {
  if (blank(raw)) return { iso: null, ambiguous: false, invalid: false };
  const s = raw!.trim();
  let m: RegExpMatchArray | null;

  if ((m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/))) {
    const [y, mo, d] = [+m[1], +m[2], +m[3]];
    return valid(y, mo, d) ? { iso: iso(y, mo, d), ambiguous: false, invalid: false }
                           : { iso: null, ambiguous: false, invalid: true };
  }
  if ((m = s.match(/^(\d{1,2})-([A-Za-z]{3})-(\d{2})$/))) {
    const mo = MONTHS[m[2].toLowerCase()];
    if (!mo) return { iso: null, ambiguous: false, invalid: true };
    return { iso: iso(2000 + +m[3], mo, +m[1]), ambiguous: false, invalid: false };
  }
  if ((m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/))) {
    const a = +m[1], b = +m[2], y = +m[3];
    if (a > 12 && b <= 12) return { iso: iso(y, b, a), ambiguous: false, invalid: false }; // D/M
    if (b > 12 && a <= 12) return { iso: iso(y, a, b), ambiguous: false, invalid: false }; // M/D
    if (a <= 12 && b <= 12) {
      const [mo, d] = monthFirstDefault ? [a, b] : [b, a];
      return { iso: iso(y, mo, d), ambiguous: true, invalid: false };
    }
    return { iso: null, ambiguous: false, invalid: true };
  }
  return { iso: null, ambiguous: false, invalid: true };
}

export function normalizeStatus(raw: string | null | undefined): string | null {
  if (blank(raw)) return null;
  return raw!.trim().replace(/\s+/g, " ").toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function normalizeLine(raw: string | null | undefined): string | null {
  if (blank(raw)) return null;
  const m = raw!.trim().match(/(\d+)/);
  return m ? `L${m[1]}` : raw!.trim();
}

export function normalizeUom(raw: string | null | undefined): string | null {
  if (blank(raw)) return null;
  const t = normalizeText(raw);
  if (["met", "meter", "m"].includes(t)) return "m";
  return t;
}
```

- [ ] **Step 4: Run to verify pass**

```bash
pnpm test src/server/tools/master-data/__tests__/normalize.test.ts
# Expected: PASS (all groups)
```

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat: value normalization (qty/price/date/currency/text/status/line/uom)"
```

---

### Task 6: Customer resolution (`resolve-customer.ts`)

**Files:**
- Create: `src/server/tools/master-data/resolve-customer.ts`
- Test: `src/server/tools/master-data/__tests__/resolve-customer.test.ts`

**Interfaces:**
- Consumes: `normalizeText` from `normalize.ts`; `EntityMatch` from `types.ts`.
- Produces:
  - `type AliasRow = { canonical_customer: string; alias: string }`
  - `buildCustomerResolver(aliasRows: AliasRow[]): { master: MasterCustomerRow[]; resolve: (raw: string) => EntityMatch }`

- [ ] **Step 1: Write the failing test**

```ts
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
```

- [ ] **Step 2: Run to verify fail**

```bash
pnpm test src/server/tools/master-data/__tests__/resolve-customer.test.ts
# Expected: FAIL — module not found
```

- [ ] **Step 3: Implement resolve-customer.ts**

```ts
import { normalizeText } from "./normalize";
import type { EntityMatch, MasterCustomerRow } from "./types";

export type AliasRow = { canonical_customer: string; alias: string };

export function buildCustomerResolver(aliasRows: AliasRow[]) {
  const canonicals = [...new Set(aliasRows.map((a) => a.canonical_customer.trim()))].sort(
    (a, b) => a.localeCompare(b),
  );
  const idByCanonical = new Map<string, string>();
  const master: MasterCustomerRow[] = canonicals.map((c, i) => {
    const master_id = `CUST-${String(i + 1).padStart(4, "0")}`;
    idByCanonical.set(c, master_id);
    return { master_id, canonical_customer: c };
  });

  const exact = new Map<string, string>();   // raw alias -> canonical (case-sensitive)
  const norm = new Map<string, string>();     // normalized alias -> canonical
  for (const { canonical_customer, alias } of aliasRows) {
    const c = canonical_customer.trim();
    exact.set(alias, c);
    norm.set(normalizeText(alias), c);
    norm.set(normalizeText(c), c); // canonical itself is matchable
  }

  function resolve(raw: string): EntityMatch {
    if (raw != null && exact.has(raw)) {
      const c = exact.get(raw)!;
      return { canonical: c, masterId: idByCanonical.get(c) ?? null, rule: "exact_alias", confidence: 1 };
    }
    const key = normalizeText(raw);
    if (norm.has(key)) {
      const c = norm.get(key)!;
      return { canonical: c, masterId: idByCanonical.get(c) ?? null, rule: "normalized_code", confidence: 0.95 };
    }
    return { canonical: null, masterId: null, rule: "unmatched", confidence: 0 };
  }

  return { master, resolve };
}
```

- [ ] **Step 4: Run to verify pass**

```bash
pnpm test src/server/tools/master-data/__tests__/resolve-customer.test.ts
# Expected: PASS
```

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat: customer resolution (alias index, CUST ids, confidence)"
```

---

### Task 7: Style resolution (`resolve-style.ts`)

**Files:**
- Create: `src/server/tools/master-data/resolve-style.ts`
- Test: `src/server/tools/master-data/__tests__/resolve-style.test.ts`

**Interfaces:**
- Consumes: `EntityMatch`, `MasterStyleRow` from `types.ts`.
- Produces:
  - `normalizeStyle(raw: string | null | undefined): string | null` (canonical like `ST-1024`, `DCT-4420`, or null)
  - `buildStyleResolver(rawStyles: (string | null | undefined)[]): { master: MasterStyleRow[]; resolve: (raw: string) => EntityMatch }`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, it, expect } from "vitest";
import { normalizeStyle, buildStyleResolver } from "~/server/tools/master-data/resolve-style";

describe("normalizeStyle", () => {
  it("collapses the ST family into one canonical", () => {
    for (const v of ["ST-1024", "ST1024", "STYLE 1024", "ST 1024", "st-1024", "STYLE-1024"]) {
      expect(normalizeStyle(v)).toBe("ST-1024");
    }
  });
  it("collapses the DCT-4420 family (incl DC T4420 / STYLE T4420)", () => {
    for (const v of ["dct-4420", "DCT 4420", "DCT4420", "DC T4420", "STYLE T4420", "STYLE-T4420"]) {
      expect(normalizeStyle(v)).toBe("DCT-4420");
    }
  });
  it("never infers a style from a bare number", () => {
    expect(normalizeStyle("2025")).toBeNull();
  });
  it("blank = null", () => { expect(normalizeStyle("")).toBeNull(); });
});

describe("buildStyleResolver", () => {
  it("assigns deterministic STYLE ids and resolves variants to one id", () => {
    const { master, resolve } = buildStyleResolver(["ST 1024", "STYLE-1024", "DC T4420"]);
    expect(master.map((m) => m.canonical_style)).toEqual(["DCT-4420", "ST-1024"]);
    expect(master[0].master_id).toBe("STYLE-0001");
    expect(resolve("ST1024").masterId).toBe(resolve("STYLE 1024").masterId);
    expect(resolve("ST1024").rule).toBe("normalized_code");
    expect(resolve("2025").rule).toBe("unmatched");
  });
});
```

- [ ] **Step 2: Run to verify fail**

```bash
pnpm test src/server/tools/master-data/__tests__/resolve-style.test.ts
# Expected: FAIL — module not found
```

- [ ] **Step 3: Implement resolve-style.ts**

```ts
import type { EntityMatch, MasterStyleRow } from "./types";

export function normalizeStyle(raw: string | null | undefined): string | null {
  if (raw == null || raw.trim() === "") return null;
  const upper = raw.toUpperCase().replace(/\s+/g, " ").trim();
  const stripped = upper.replace(/[\s\-_.]/g, "");

  // DCT-4420 family: detect the T4420 / 4420 core regardless of prefix.
  if (/T4420$/.test(stripped) || /^DCT4420$/.test(stripped) || /DC?T?4420$/.test(stripped)) {
    if (stripped.includes("4420")) return "DCT-4420";
  }

  // Generic: alpha prefix + numeric suffix, STYLE -> ST.
  const m = stripped.match(/^([A-Z]+?)0*(\d{3,})$/) ?? stripped.match(/^([A-Z]+)(\d{3,})$/);
  if (!m) return null; // bare number (no alpha prefix) never becomes a style
  let prefix = m[1];
  const num = m[2];
  if (prefix === "STYLE") prefix = "ST";
  return `${prefix}-${num}`;
}

export function buildStyleResolver(rawStyles: (string | null | undefined)[]) {
  const canonicals = [...new Set(rawStyles.map(normalizeStyle).filter((s): s is string => !!s))]
    .sort((a, b) => a.localeCompare(b));
  const idByCanonical = new Map<string, string>();
  const master: MasterStyleRow[] = canonicals.map((c, i) => {
    const master_id = `STYLE-${String(i + 1).padStart(4, "0")}`;
    idByCanonical.set(c, master_id);
    return { master_id, canonical_style: c };
  });

  function resolve(raw: string): EntityMatch {
    const canonical = normalizeStyle(raw);
    if (canonical && idByCanonical.has(canonical)) {
      return { canonical, masterId: idByCanonical.get(canonical)!, rule: "normalized_code", confidence: 0.95 };
    }
    return { canonical: null, masterId: null, rule: "unmatched", confidence: 0 };
  }

  return { master, resolve };
}
```

Note: the `DC T4420` case requires care — after stripping separators `DC T4420` → `DCT4420`; `STYLE T4420` → `STYLET4420` (matches `T4420$` + contains `4420`). The guard above handles both. Verify with the test; if `STYLET4420` slips through the generic regex first, the DCT check runs **before** the generic match, so it wins.

- [ ] **Step 4: Run to verify pass**

```bash
pnpm test src/server/tools/master-data/__tests__/resolve-style.test.ts
# Expected: PASS
```

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat: style resolution (STYLE->ST collapse, DCT-4420 guard, STYLE ids)"
```

---

### Task 8: buyer_po join key (`buyer-po.ts`)

**Files:**
- Create: `src/server/tools/master-data/buyer-po.ts`
- Test: `src/server/tools/master-data/__tests__/buyer-po.test.ts`

**Interfaces:**
- Consumes: nothing.
- Produces:
  - `const PO_PREFIX_TO_CUSTOMER: Record<string, string>`
  - `type BuyerPo = { raw: string; normalized: string | null; prefix: string | null; orderKey: string | null; customer: string | null }`
  - `parseBuyerPo(raw: string | null | undefined): BuyerPo`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, it, expect } from "vitest";
import { parseBuyerPo, PO_PREFIX_TO_CUSTOMER } from "~/server/tools/master-data/buyer-po";

describe("parseBuyerPo", () => {
  it("normalizes case/sep/space and extracts prefix + order key", () => {
    for (const raw of [" TAR-450010", "tar450010", "TAR450010 ", "Tar-450010"]) {
      const p = parseBuyerPo(raw);
      expect(p.prefix).toBe("TAR");
      expect(p.orderKey).toBe("450010");
      expect(p.customer).toBe("Target");
    }
  });
  it("maps every known prefix to a customer", () => {
    expect(PO_PREFIX_TO_CUSTOMER).toMatchObject({
      WAL: "Walmart", COS: "Costco", DEC: "Decathlon", NEW: "New Era", MLB: "MLB", TAR: "Target",
    });
  });
  it("blank PO -> all null", () => {
    const p = parseBuyerPo("");
    expect(p.orderKey).toBeNull();
    expect(p.customer).toBeNull();
  });
});
```

- [ ] **Step 2: Run to verify fail**

```bash
pnpm test src/server/tools/master-data/__tests__/buyer-po.test.ts
# Expected: FAIL — module not found
```

- [ ] **Step 3: Implement buyer-po.ts**

```ts
export const PO_PREFIX_TO_CUSTOMER: Record<string, string> = {
  WAL: "Walmart", COS: "Costco", DEC: "Decathlon",
  NEW: "New Era", MLB: "MLB", TAR: "Target",
};

export type BuyerPo = {
  raw: string;
  normalized: string | null;
  prefix: string | null;
  orderKey: string | null;
  customer: string | null;
};

export function parseBuyerPo(raw: string | null | undefined): BuyerPo {
  const original = raw ?? "";
  if (original.trim() === "") {
    return { raw: original, normalized: null, prefix: null, orderKey: null, customer: null };
  }
  const normalized = original.toUpperCase().replace(/[\s\-]/g, "");
  const m = normalized.match(/^([A-Z]{3})(\d{6})$/);
  if (!m) return { raw: original, normalized, prefix: null, orderKey: null, customer: null };
  const prefix = m[1];
  return {
    raw: original,
    normalized,
    prefix,
    orderKey: m[2],
    customer: PO_PREFIX_TO_CUSTOMER[prefix] ?? null,
  };
}
```

- [ ] **Step 4: Run to verify pass**

```bash
pnpm test src/server/tools/master-data/__tests__/buyer-po.test.ts
# Expected: PASS
```

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat: buyer_po join key (prefix->customer, order key)"
```

---

### Task 9: Material resolution (`resolve-material.ts`)

**Files:**
- Create: `src/server/tools/master-data/resolve-material.ts`
- Test: `src/server/tools/master-data/__tests__/resolve-material.test.ts`

**Interfaces:**
- Consumes: `EntityMatch`, `MasterMaterialRow` from `types.ts`.
- Produces:
  - `normalizeMaterialCode(raw: string | null | undefined): string | null` (e.g. `TRIM-09`)
  - `buildMaterialResolver(rows: { code: string; desc: string }[]): { master: MasterMaterialRow[]; resolve: (raw: string) => EntityMatch }`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, it, expect } from "vitest";
import { normalizeMaterialCode, buildMaterialResolver } from "~/server/tools/master-data/resolve-material";

describe("normalizeMaterialCode", () => {
  it("re-inserts hyphen and preserves leading zeros", () => {
    expect(normalizeMaterialCode("TRIM21")).toBe("TRIM-21");
    expect(normalizeMaterialCode("TRIM-21")).toBe("TRIM-21");
    expect(normalizeMaterialCode("YRN03")).toBe("YRN-03");
    expect(normalizeMaterialCode("FAB77")).toBe("FAB-77");
  });
  it("blank = null", () => { expect(normalizeMaterialCode("")).toBeNull(); });
});

describe("buildMaterialResolver", () => {
  it("assigns deterministic MAT ids and keeps desc", () => {
    const { master, resolve } = buildMaterialResolver([
      { code: "FAB77", desc: "Poly mesh fabric" },
      { code: "FAB-77", desc: "Poly mesh fabric" },
      { code: "TRIM09", desc: "Metal buckle" },
    ]);
    expect(master.map((m) => `${m.master_id}:${m.canonical_code}`)).toEqual([
      "MAT-0001:FAB-77", "MAT-0002:TRIM-09",
    ]);
    expect(resolve("FAB77").masterId).toBe("MAT-0001");
    expect(resolve("FAB77").rule).toBe("normalized_code");
  });
});
```

- [ ] **Step 2: Run to verify fail**

```bash
pnpm test src/server/tools/master-data/__tests__/resolve-material.test.ts
# Expected: FAIL — module not found
```

- [ ] **Step 3: Implement resolve-material.ts**

```ts
import type { EntityMatch, MasterMaterialRow } from "./types";

export function normalizeMaterialCode(raw: string | null | undefined): string | null {
  if (raw == null || raw.trim() === "") return null;
  const stripped = raw.toUpperCase().replace(/[\s\-_.]/g, "");
  const m = stripped.match(/^([A-Z]+)(\d+)$/);
  if (!m) return null;
  return `${m[1]}-${m[2]}`; // keep numeric token verbatim -> leading zeros preserved
}

export function buildMaterialResolver(rows: { code: string; desc: string }[]) {
  const descByCanonical = new Map<string, string>();
  for (const { code, desc } of rows) {
    const c = normalizeMaterialCode(code);
    if (c && !descByCanonical.has(c)) descByCanonical.set(c, desc?.trim() ?? "");
  }
  const canonicals = [...descByCanonical.keys()].sort((a, b) => a.localeCompare(b));
  const idByCanonical = new Map<string, string>();
  const master: MasterMaterialRow[] = canonicals.map((c, i) => {
    const master_id = `MAT-${String(i + 1).padStart(4, "0")}`;
    idByCanonical.set(c, master_id);
    return { master_id, canonical_code: c, material_desc: descByCanonical.get(c) ?? "" };
  });

  function resolve(raw: string): EntityMatch {
    const canonical = normalizeMaterialCode(raw);
    if (canonical && idByCanonical.has(canonical)) {
      return { canonical, masterId: idByCanonical.get(canonical)!, rule: "normalized_code", confidence: 0.95 };
    }
    return { canonical: null, masterId: null, rule: "unmatched", confidence: 0 };
  }

  return { master, resolve };
}
```

- [ ] **Step 4: Run to verify pass**

```bash
pnpm test src/server/tools/master-data/__tests__/resolve-material.test.ts
# Expected: PASS
```

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat: material resolution (de-hyphenate, leading zeros, MAT ids)"
```

---

### Task 10: Confidence combiner (`crosswalk.ts`)

**Files:**
- Create: `src/server/tools/master-data/crosswalk.ts`
- Test: `src/server/tools/master-data/__tests__/crosswalk.test.ts`

**Interfaces:**
- Consumes: `EntityMatch`, `MatchRule` from `types.ts`; `BuyerPo` from `buyer-po.ts`.
- Produces:
  - `REVIEW_THRESHOLD = 0.8`
  - `combineCustomer(buyerMatch: EntityMatch, po: BuyerPo, customerIdByCanonical: Map<string,string>): EntityMatch` — applies cross-signal boost/conflict and po_prefix fallback.
  - `needsReview(confidence: number): boolean`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, it, expect } from "vitest";
import { combineCustomer, needsReview, REVIEW_THRESHOLD } from "~/server/tools/master-data/crosswalk";
import type { EntityMatch } from "~/server/tools/master-data/types";
import { parseBuyerPo } from "~/server/tools/master-data/buyer-po";

const idMap = new Map([["Walmart", "CUST-0004"], ["Costco", "CUST-0001"]]);
const wal: EntityMatch = { canonical: "Walmart", masterId: "CUST-0004", rule: "normalized_code", confidence: 0.95 };

describe("combineCustomer", () => {
  it("boosts to 1.0 when buyer alias + PO prefix agree", () => {
    const r = combineCustomer(wal, parseBuyerPo("WAL-450240"), idMap);
    expect(r.confidence).toBe(1);
    expect(r.canonical).toBe("Walmart");
  });
  it("derives customer from PO prefix when buyer is unmatched (material)", () => {
    const none: EntityMatch = { canonical: null, masterId: null, rule: "unmatched", confidence: 0 };
    const r = combineCustomer(none, parseBuyerPo("WAL450240"), idMap);
    expect(r.canonical).toBe("Walmart");
    expect(r.rule).toBe("po_prefix");
    expect(r.confidence).toBe(0.9);
  });
  it("drops below threshold + flags when alias and PO prefix disagree", () => {
    const r = combineCustomer(wal, parseBuyerPo("COS-450240"), idMap);
    expect(r.confidence).toBeLessThan(REVIEW_THRESHOLD);
    expect(r.notes).toMatch(/conflict/i);
  });
});

describe("needsReview", () => {
  it("flags < 0.8", () => {
    expect(needsReview(0.79)).toBe(true);
    expect(needsReview(0.8)).toBe(false);
    expect(needsReview(0.95)).toBe(false);
  });
});
```

- [ ] **Step 2: Run to verify fail**

```bash
pnpm test src/server/tools/master-data/__tests__/crosswalk.test.ts
# Expected: FAIL — module not found
```

- [ ] **Step 3: Implement crosswalk.ts**

```ts
import type { EntityMatch } from "./types";
import type { BuyerPo } from "./buyer-po";

export const REVIEW_THRESHOLD = 0.8;

export function needsReview(confidence: number): boolean {
  return confidence < REVIEW_THRESHOLD;
}

export function combineCustomer(
  buyerMatch: EntityMatch,
  po: BuyerPo,
  customerIdByCanonical: Map<string, string>,
): EntityMatch {
  const poCustomer = po.customer;
  // Both present:
  if (buyerMatch.canonical && poCustomer) {
    if (buyerMatch.canonical === poCustomer) {
      return { ...buyerMatch, confidence: 1, rule: buyerMatch.rule, notes: "buyer + PO prefix agree" };
    }
    return {
      ...buyerMatch,
      confidence: 0.5,
      notes: `conflict: buyer=${buyerMatch.canonical} vs PO prefix=${poCustomer}`,
    };
  }
  // Buyer only:
  if (buyerMatch.canonical) return buyerMatch;
  // PO only (material rows with no buyer column):
  if (poCustomer) {
    return {
      canonical: poCustomer,
      masterId: customerIdByCanonical.get(poCustomer) ?? null,
      rule: "po_prefix",
      confidence: 0.9,
      notes: "derived from PO prefix",
    };
  }
  return { canonical: null, masterId: null, rule: "unmatched", confidence: 0, notes: "no buyer, no PO" };
}
```

- [ ] **Step 4: Run to verify pass**

```bash
pnpm test src/server/tools/master-data/__tests__/crosswalk.test.ts
# Expected: PASS
```

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat: confidence combiner (cross-signal boost/conflict, review threshold)"
```

---

### Task 11: Dedupe (`dedupe.ts`)

**Files:**
- Create: `src/server/tools/master-data/dedupe.ts`
- Test: `src/server/tools/master-data/__tests__/dedupe.test.ts`

**Interfaces:**
- Consumes: nothing.
- Produces:
  - `dedupeByKey<T>(rows: T[], keyOf: (row: T) => string): { kept: T[]; duplicates: T[] }` — keeps first occurrence per key, returns later occurrences as duplicates.

- [ ] **Step 1: Write the failing test**

```ts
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
```

- [ ] **Step 2: Run to verify fail**

```bash
pnpm test src/server/tools/master-data/__tests__/dedupe.test.ts
# Expected: FAIL — module not found
```

- [ ] **Step 3: Implement dedupe.ts**

```ts
export function dedupeByKey<T>(rows: T[], keyOf: (row: T) => string): { kept: T[]; duplicates: T[] } {
  const seen = new Set<string>();
  const kept: T[] = [];
  const duplicates: T[] = [];
  for (const row of rows) {
    const k = keyOf(row);
    if (seen.has(k)) duplicates.push(row);
    else { seen.add(k); kept.push(row); }
  }
  return { kept, duplicates };
}
```

- [ ] **Step 4: Run to verify pass**

```bash
pnpm test src/server/tools/master-data/__tests__/dedupe.test.ts
# Expected: PASS
```

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat: post-normalization dedupe by source record id"
```

---

### Task 12: CSV parse + role detection (`parse.ts`)

**Files:**
- Create: `src/server/tools/master-data/parse.ts`
- Test: `src/server/tools/master-data/__tests__/parse.test.ts`

**Interfaces:**
- Consumes: `RawRows`, `SourceSystem` from `types.ts`.
- Produces:
  - `parseCsv(text: string): RawRows` (papaparse, header row, all values trimmed strings)
  - `detectRole(headers: string[]): SourceSystem | "aliases" | null`

- [ ] **Step 1: Write the failing test**

```ts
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
```

- [ ] **Step 2: Run to verify fail**

```bash
pnpm test src/server/tools/master-data/__tests__/parse.test.ts
# Expected: FAIL — module not found
```

- [ ] **Step 3: Implement parse.ts**

```ts
import Papa from "papaparse";
import type { RawRows, SourceSystem } from "./types";

export function parseCsv(text: string): RawRows {
  const out = Papa.parse<Record<string, string>>(text, {
    header: true,
    skipEmptyLines: "greedy",
    transform: (v) => (typeof v === "string" ? v.trim() : v),
    transformHeader: (h) => h.trim(),
  });
  return (out.data ?? []).filter((r) => Object.values(r).some((v) => v !== ""));
}

export function detectRole(headers: string[]): SourceSystem | "aliases" | null {
  const h = new Set(headers.map((x) => x.toLowerCase()));
  if (h.has("sales_order_no")) return "sales";
  if (h.has("prod_order_no")) return "production";
  if (h.has("material_po_no")) return "material";
  if (h.has("canonical_customer") && h.has("alias")) return "aliases";
  return null;
}
```

- [ ] **Step 4: Run to verify pass**

```bash
pnpm test src/server/tools/master-data/__tests__/parse.test.ts
# Expected: PASS
```

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat: csv parse + header-based role detection"
```

---

### Task 13: Facts builder (`facts.ts`)

**Files:**
- Create: `src/server/tools/master-data/facts.ts`
- Test: `src/server/tools/master-data/__tests__/facts.test.ts`

**Interfaces:**
- Consumes: normalize fns; `parseBuyerPo`; `EntityMatch`, fact row types from `types.ts`.
- Produces:
  - `type Resolvers = { customer: (raw: string) => EntityMatch; style: (raw: string) => EntityMatch; material: (raw: string) => EntityMatch; customerIdByCanonical: Map<string, string> }`
  - `buildSalesFacts(rows: RawRows, r: Resolvers): { facts: FactSalesRow[]; crosswalk: CrosswalkRow[]; review: ReviewRow[] }`
  - `buildProductionFacts(rows, r)` and `buildMaterialFacts(rows, r)` with the same return shape (using `FactProductionRow` / `FactMaterialRow`).

- [ ] **Step 1: Write the failing test (sales path covers normalize + resolve + crosswalk + review wiring)**

```ts
import { describe, it, expect } from "vitest";
import { buildSalesFacts, type Resolvers } from "~/server/tools/master-data/facts";

const resolvers: Resolvers = {
  customer: (raw) => raw.toLowerCase().includes("mlb")
    ? { canonical: "MLB", masterId: "CUST-0002", rule: "exact_alias", confidence: 1 }
    : { canonical: null, masterId: null, rule: "unmatched", confidence: 0 },
  style: (raw) => raw.replace(/\D/g, "") === "7788"
    ? { canonical: "ST-7788", masterId: "STYLE-0007", rule: "normalized_code", confidence: 0.95 }
    : { canonical: null, masterId: null, rule: "unmatched", confidence: 0 },
  material: () => ({ canonical: null, masterId: null, rule: "unmatched", confidence: 0 }),
  customerIdByCanonical: new Map([["MLB", "CUST-0002"]]),
};

describe("buildSalesFacts", () => {
  const rows = [{
    sales_order_no: "SO-001", buyer_name: "MLB", buyer_po: "MLB-450001",
    style_code: "ST 7788", order_qty: "8,000", unit_price: "4.10", currency: "usd",
    order_date: "2025-05-08", ship_date: "", status: "Confirmed",
  }];
  const { facts, crosswalk, review } = buildSalesFacts(rows, resolvers);

  it("normalizes values and links master ids", () => {
    expect(facts[0]).toMatchObject({
      sales_order_no: "SO-001", customer_id: "CUST-0002", style_id: "STYLE-0007",
      order_key: "450001", order_qty: 8000, unit_price: 4.1, currency: "USD",
      order_date: "2025-05-08", ship_date: null, status: "Confirmed",
    });
  });
  it("emits crosswalk rows for customer + style", () => {
    expect(crosswalk.filter((c) => c.source_record_id === "SO-001").map((c) => c.entity_type).sort())
      .toEqual(["customer", "style"]);
  });
  it("does not flag a fully-resolved row", () => {
    expect(review).toHaveLength(0);
  });
});
```

- [ ] **Step 2: Run to verify fail**

```bash
pnpm test src/server/tools/master-data/__tests__/facts.test.ts
# Expected: FAIL — module not found
```

- [ ] **Step 3: Implement facts.ts**

```ts
import {
  normalizeQuantity, normalizePrice, normalizeCurrency, normalizeDate,
  normalizeStatus, normalizeLine, normalizeUom,
} from "./normalize";
import { parseBuyerPo } from "./buyer-po";
import { combineCustomer, needsReview } from "./crosswalk";
import type {
  RawRows, EntityMatch, CrosswalkRow, ReviewRow,
  FactSalesRow, FactProductionRow, FactMaterialRow, SourceSystem, EntityType,
} from "./types";

export type Resolvers = {
  customer: (raw: string) => EntityMatch;
  style: (raw: string) => EntityMatch;
  material: (raw: string) => EntityMatch;
  customerIdByCanonical: Map<string, string>;
};

function crosswalkRow(
  source_system: SourceSystem, source_record_id: string, entity_type: EntityType,
  raw_key: string, match: EntityMatch,
): CrosswalkRow {
  return {
    source_system, source_record_id, entity_type, raw_key,
    master_id: match.masterId ?? "",
    match_rule: match.rule, confidence: match.confidence, notes: match.notes ?? "",
  };
}

function pushReview(
  review: ReviewRow[], source_system: SourceSystem, id: string,
  field: string, raw_value: string, match: EntityMatch,
) {
  if (needsReview(match.confidence)) {
    review.push({
      source_system, source_record_id: id, field, raw_value,
      confidence: match.confidence,
      reason: match.notes || `low confidence ${field}`,
    });
  }
}

function flagDate(
  review: ReviewRow[], source_system: SourceSystem, id: string, field: string,
  raw: string, d: { ambiguous: boolean; invalid: boolean },
) {
  if (d.invalid && raw.trim() !== "") {
    review.push({ source_system, source_record_id: id, field, raw_value: raw, confidence: 0, reason: "invalid date" });
  } else if (d.ambiguous) {
    review.push({ source_system, source_record_id: id, field, raw_value: raw, confidence: 0.5, reason: "ambiguous date order" });
  }
}

export function buildSalesFacts(rows: RawRows, r: Resolvers) {
  const facts: FactSalesRow[] = [];
  const crosswalk: CrosswalkRow[] = [];
  const review: ReviewRow[] = [];
  for (const row of rows) {
    const id = row.sales_order_no ?? "";
    const po = parseBuyerPo(row.buyer_po);
    const cust = combineCustomer(r.customer(row.buyer_name ?? ""), po, r.customerIdByCanonical);
    const style = r.style(row.style_code ?? "");
    const order = normalizeDate(row.order_date);
    const ship = normalizeDate(row.ship_date);
    crosswalk.push(crosswalkRow("sales", id, "customer", row.buyer_name ?? "", cust));
    crosswalk.push(crosswalkRow("sales", id, "style", row.style_code ?? "", style));
    pushReview(review, "sales", id, "customer", row.buyer_name ?? "", cust);
    pushReview(review, "sales", id, "style", row.style_code ?? "", style);
    flagDate(review, "sales", id, "order_date", row.order_date ?? "", order);
    flagDate(review, "sales", id, "ship_date", row.ship_date ?? "", ship);
    facts.push({
      sales_order_no: id, customer_id: cust.masterId, style_id: style.masterId,
      order_key: po.orderKey, order_qty: normalizeQuantity(row.order_qty),
      unit_price: normalizePrice(row.unit_price), currency: normalizeCurrency(row.currency),
      order_date: order.iso, ship_date: ship.iso, status: normalizeStatus(row.status),
      min_confidence: Math.min(cust.confidence, style.confidence),
    });
  }
  return { facts, crosswalk, review };
}

export function buildProductionFacts(rows: RawRows, r: Resolvers) {
  const facts: FactProductionRow[] = [];
  const crosswalk: CrosswalkRow[] = [];
  const review: ReviewRow[] = [];
  for (const row of rows) {
    const id = row.prod_order_no ?? "";
    const po = parseBuyerPo(row.buyer_po_ref);
    const cust = combineCustomer(r.customer(row.buyer ?? ""), po, r.customerIdByCanonical);
    const style = r.style(row.style_ref ?? "");
    const start = normalizeDate(row.start_date);
    const finish = normalizeDate(row.finish_date);
    crosswalk.push(crosswalkRow("production", id, "customer", row.buyer ?? "", cust));
    crosswalk.push(crosswalkRow("production", id, "style", row.style_ref ?? "", style));
    pushReview(review, "production", id, "customer", row.buyer ?? "", cust);
    pushReview(review, "production", id, "style", row.style_ref ?? "", style);
    flagDate(review, "production", id, "start_date", row.start_date ?? "", start);
    flagDate(review, "production", id, "finish_date", row.finish_date ?? "", finish);
    facts.push({
      prod_order_no: id, customer_id: cust.masterId, style_id: style.masterId,
      order_key: po.orderKey, line: normalizeLine(row.line),
      planned_qty: normalizeQuantity(row.planned_qty), actual_qty: normalizeQuantity(row.actual_qty),
      start_date: start.iso, finish_date: finish.iso, status: normalizeStatus(row.status),
      min_confidence: Math.min(cust.confidence, style.confidence),
    });
  }
  return { facts, crosswalk, review };
}

export function buildMaterialFacts(rows: RawRows, r: Resolvers) {
  const facts: FactMaterialRow[] = [];
  const crosswalk: CrosswalkRow[] = [];
  const review: ReviewRow[] = [];
  for (const row of rows) {
    const id = row.material_po_no ?? "";
    const po = parseBuyerPo(row.buyer_po);
    const cust = combineCustomer({ canonical: null, masterId: null, rule: "unmatched", confidence: 0 }, po, r.customerIdByCanonical);
    const style = r.style(row.related_style ?? "");
    const mat = r.material(row.material_code ?? "");
    const order = normalizeDate(row.order_date);
    crosswalk.push(crosswalkRow("material", id, "material", row.material_code ?? "", mat));
    crosswalk.push(crosswalkRow("material", id, "style", row.related_style ?? "", style));
    crosswalk.push(crosswalkRow("material", id, "customer", row.buyer_po ?? "", cust));
    pushReview(review, "material", id, "material", row.material_code ?? "", mat);
    pushReview(review, "material", id, "style", row.related_style ?? "", style);
    pushReview(review, "material", id, "customer", row.buyer_po ?? "", cust);
    flagDate(review, "material", id, "order_date", row.order_date ?? "", order);
    facts.push({
      material_po_no: id, material_id: mat.masterId, style_id: style.masterId,
      customer_id: cust.masterId, order_key: po.orderKey,
      qty: normalizeQuantity(row.qty), unit_cost: normalizePrice(row.unit_cost),
      currency: normalizeCurrency(row.currency), uom: normalizeUom(row.uom),
      color: row.color ? row.color.trim() : null, order_date: order.iso,
      min_confidence: Math.min(mat.confidence, style.confidence),
    });
  }
  return { facts, crosswalk, review };
}
```

- [ ] **Step 4: Run to verify pass**

```bash
pnpm test src/server/tools/master-data/__tests__/facts.test.ts
# Expected: PASS
```

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat: fact builders (sales/production/material) with crosswalk + review wiring"
```

---

### Task 14: DQ report (`dq-report.ts`)

**Files:**
- Create: `src/server/tools/master-data/dq-report.ts`
- Test: `src/server/tools/master-data/__tests__/dq-report.test.ts`

**Interfaces:**
- Consumes: result row types + `ReviewRow`, `CrosswalkRow` from `types.ts`.
- Produces:
  - `type DqInput = { counts: Record<SourceSystem, number>; masterCustomer; masterStyle; masterMaterial; crosswalk; reviewQueue; duplicates: { source_system: SourceSystem; id: string }[] }`
  - `buildDqReport(input: DqInput): { markdown: string; stats: Record<string, number> }`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, it, expect } from "vitest";
import { buildDqReport } from "~/server/tools/master-data/dq-report";

describe("buildDqReport", () => {
  const { markdown, stats } = buildDqReport({
    counts: { sales: 60, production: 46, material: 48 },
    masterCustomer: [{ master_id: "CUST-0001", canonical_customer: "Costco" }],
    masterStyle: [{ master_id: "STYLE-0001", canonical_style: "ST-1024" }],
    masterMaterial: [{ master_id: "MAT-0001", canonical_code: "FAB-77", material_desc: "x" }],
    crosswalk: [],
    reviewQueue: [
      { source_system: "sales", source_record_id: "SO-002", field: "order_date", raw_value: "4/12/2025", confidence: 0.5, reason: "ambiguous date order" },
    ],
    duplicates: [{ source_system: "sales", id: "SO-009" }],
  });

  it("reports row counts and entity counts", () => {
    expect(stats.sales_rows).toBe(60);
    expect(stats.customers_created).toBe(1);
    expect(stats.duplicates).toBe(1);
    expect(stats.review_items).toBe(1);
  });
  it("renders markdown with a human-review section", () => {
    expect(markdown).toMatch(/# Data Quality Report/);
    expect(markdown).toMatch(/Human Review/i);
    expect(markdown).toMatch(/SO-002/);
  });
});
```

- [ ] **Step 2: Run to verify fail**

```bash
pnpm test src/server/tools/master-data/__tests__/dq-report.test.ts
# Expected: FAIL — module not found
```

- [ ] **Step 3: Implement dq-report.ts**

```ts
import type {
  SourceSystem, MasterCustomerRow, MasterStyleRow, MasterMaterialRow, CrosswalkRow, ReviewRow,
} from "./types";

export type DqInput = {
  counts: Record<SourceSystem, number>;
  masterCustomer: MasterCustomerRow[];
  masterStyle: MasterStyleRow[];
  masterMaterial: MasterMaterialRow[];
  crosswalk: CrosswalkRow[];
  reviewQueue: ReviewRow[];
  duplicates: { source_system: SourceSystem; id: string }[];
};

export function buildDqReport(input: DqInput): { markdown: string; stats: Record<string, number> } {
  const unmatched = input.crosswalk.filter((c) => c.match_rule === "unmatched").length;
  const invalidDates = input.reviewQueue.filter((r) => r.reason === "invalid date").length;
  const lowConf = input.reviewQueue.filter((r) => r.confidence < 0.8 && r.reason !== "invalid date" && r.reason !== "ambiguous date order").length;

  const stats: Record<string, number> = {
    sales_rows: input.counts.sales, production_rows: input.counts.production, material_rows: input.counts.material,
    customers_created: input.masterCustomer.length,
    styles_created: input.masterStyle.length,
    materials_created: input.masterMaterial.length,
    duplicates: input.duplicates.length,
    unmatched, invalid_dates: invalidDates, low_confidence: lowConf,
    review_items: input.reviewQueue.length,
  };

  const top = [...input.reviewQueue].sort((a, b) => a.confidence - b.confidence).slice(0, 25);
  const reviewTable = [
    "| source | record | field | raw value | confidence | reason |",
    "| --- | --- | --- | --- | --- | --- |",
    ...top.map((r) => `| ${r.source_system} | ${r.source_record_id} | ${r.field} | ${r.raw_value} | ${r.confidence} | ${r.reason} |`),
  ].join("\n");

  const dupTable = input.duplicates.length
    ? input.duplicates.map((d) => `- ${d.source_system}: ${d.id}`).join("\n")
    : "_none_";

  const markdown = `# Data Quality Report

## Row counts by source
- sales: ${stats.sales_rows}
- production: ${stats.production_rows}
- material: ${stats.material_rows}

## Master entities created
- customers: ${stats.customers_created}
- styles: ${stats.styles_created}
- materials: ${stats.materials_created}

## Issues
- duplicates: ${stats.duplicates}
- unmatched references: ${stats.unmatched}
- invalid dates: ${stats.invalid_dates}
- low-confidence matches: ${stats.low_confidence}
- total review items: ${stats.review_items}

## Duplicates
${dupTable}

## Top records needing Human Review
${reviewTable}
`;

  return { markdown, stats };
}
```

- [ ] **Step 4: Run to verify pass**

```bash
pnpm test src/server/tools/master-data/__tests__/dq-report.test.ts
# Expected: PASS
```

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat: data quality report (stats + markdown with review queue)"
```

---

### Task 15: Pipeline orchestrator + integration test on real sample data (`pipeline.ts`)

**Files:**
- Create: `src/server/tools/master-data/pipeline.ts`
- Test: `src/server/tools/master-data/__tests__/pipeline.test.ts`

**Interfaces:**
- Consumes: everything above.
- Produces:
  - `runPipeline(raw: { sales?: string; material?: string; production?: string; aliases?: string }): PipelineResult`

- [ ] **Step 1: Write the failing integration test (reads the real CSVs)**

```ts
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { runPipeline } from "~/server/tools/master-data/pipeline";

const DIR = "/Users/tuanhungnguyen/Desktop/png-test /png_live_test/data";
const read = (f: string) => readFileSync(`${DIR}/${f}`, "utf8");

describe("runPipeline (real sample data)", () => {
  const result = runPipeline({
    sales: read("sales_orders.csv"),
    production: read("production_orders.csv"),
    material: read("material_purchases.csv"),
    aliases: read("buyer_aliases.csv"),
  });

  it("creates the 6 canonical customers and 8 styles and 6 materials", () => {
    expect(result.masterCustomer.map((c) => c.canonical_customer).sort()).toEqual(
      ["Costco", "Decathlon", "MLB", "New Era", "Target", "Walmart"],
    );
    expect(result.masterStyle.map((s) => s.canonical_style).sort()).toEqual(
      ["DCT-4420", "ST-1024", "ST-2025", "ST-3090", "ST-5555", "ST-6611", "ST-7788", "ST-8800"],
    );
    expect(result.masterMaterial).toHaveLength(6);
  });

  it("collapses the ST-1024 family to a single style id across files", () => {
    const cw = result.crosswalk.filter((c) => c.entity_type === "style" && c.master_id);
    const ids = new Set(
      cw.filter((c) => ["ST-1024", "ST1024", "STYLE 1024", "ST 1024"].includes(c.raw_key)).map((c) => c.master_id),
    );
    expect(ids.size).toBe(1);
  });

  it("flags low-confidence rows but never throws and never drops rows", () => {
    expect(result.reviewQueue.length).toBeGreaterThan(0);
    expect(result.factSales.length).toBeGreaterThan(0);
    expect(result.dqReportMarkdown).toMatch(/# Data Quality Report/);
  });

  it("detects the 4 duplicate sales orders", () => {
    expect(result.dqStats.duplicates).toBeGreaterThanOrEqual(4);
  });
});
```

- [ ] **Step 2: Run to verify fail**

```bash
pnpm test src/server/tools/master-data/__tests__/pipeline.test.ts
# Expected: FAIL — module not found
```

- [ ] **Step 3: Implement pipeline.ts**

```ts
import { parseCsv } from "./parse";
import { buildCustomerResolver, type AliasRow } from "./resolve-customer";
import { buildStyleResolver } from "./resolve-style";
import { buildMaterialResolver } from "./resolve-material";
import { buildSalesFacts, buildProductionFacts, buildMaterialFacts, type Resolvers } from "./facts";
import { dedupeByKey } from "./dedupe";
import { buildDqReport } from "./dq-report";
import { normalizeStyle } from "./resolve-style";
import type { PipelineResult, RawRows, SourceSystem } from "./types";

export function runPipeline(raw: {
  sales?: string; material?: string; production?: string; aliases?: string;
}): PipelineResult {
  const sales = raw.sales ? parseCsv(raw.sales) : [];
  const production = raw.production ? parseCsv(raw.production) : [];
  const material = raw.material ? parseCsv(raw.material) : [];
  const aliasRows = (raw.aliases ? parseCsv(raw.aliases) : []) as unknown as AliasRow[];

  // Customers from alias table.
  const { master: masterCustomer, resolve: resolveCustomer } = buildCustomerResolver(
    aliasRows.map((a) => ({ canonical_customer: a.canonical_customer, alias: a.alias })),
  );
  const customerIdByCanonical = new Map(masterCustomer.map((c) => [c.canonical_customer, c.master_id]));

  // Styles from every style column across files.
  const allStyleRaw = [
    ...sales.map((r) => r.style_code),
    ...production.map((r) => r.style_ref),
    ...material.map((r) => r.related_style),
  ];
  const { master: masterStyle, resolve: resolveStyle } = buildStyleResolver(allStyleRaw);

  // Materials from material file.
  const { master: masterMaterial, resolve: resolveMaterial } = buildMaterialResolver(
    material.map((r) => ({ code: r.material_code ?? "", desc: r.material_desc ?? "" })),
  );

  const resolvers: Resolvers = {
    customer: resolveCustomer, style: resolveStyle, material: resolveMaterial, customerIdByCanonical,
  };

  const s = buildSalesFacts(sales, resolvers);
  const p = buildProductionFacts(production, resolvers);
  const m = buildMaterialFacts(material, resolvers);

  // Dedupe facts by source record id (post-normalization).
  const salesDedup = dedupeByKey(s.facts, (f) => f.sales_order_no);
  const prodDedup = dedupeByKey(p.facts, (f) => f.prod_order_no);
  const matDedup = dedupeByKey(m.facts, (f) => f.material_po_no);

  const duplicates = [
    ...salesDedup.duplicates.map((d) => ({ source_system: "sales" as SourceSystem, id: d.sales_order_no })),
    ...prodDedup.duplicates.map((d) => ({ source_system: "production" as SourceSystem, id: d.prod_order_no })),
    ...matDedup.duplicates.map((d) => ({ source_system: "material" as SourceSystem, id: d.material_po_no })),
  ];

  const crosswalk = [...s.crosswalk, ...p.crosswalk, ...m.crosswalk];
  const reviewQueue = [...s.review, ...p.review, ...m.review];

  const { markdown, stats } = buildDqReport({
    counts: { sales: sales.length, production: production.length, material: material.length },
    masterCustomer, masterStyle, masterMaterial, crosswalk, reviewQueue, duplicates,
  });

  return {
    masterCustomer, masterStyle, masterMaterial, crosswalk,
    factSales: salesDedup.kept, factProduction: prodDedup.kept, factMaterial: matDedup.kept,
    reviewQueue, dqReportMarkdown: markdown, dqStats: stats,
  };
}
```

- [ ] **Step 4: Run to verify pass**

```bash
pnpm test src/server/tools/master-data/__tests__/pipeline.test.ts
# Expected: PASS (all 4 assertions). If a style/customer count is off, inspect the crosswalk
# 'unmatched' rows printed by adding a temporary console.log, fix the relevant resolver, re-run.
```

- [ ] **Step 5: Run the full suite**

```bash
pnpm test
# Expected: all tests PASS.
```

- [ ] **Step 6: Commit**

```bash
git add -A && git commit -m "feat: master-data pipeline orchestrator + real-data integration test"
```

---

### Task 16: tRPC router (`master-data.ts`)

**Files:**
- Create: `src/server/api/routers/master-data.ts`
- Modify: `src/server/api/root.ts` (register the router)
- Test: `src/server/api/routers/__tests__/master-data.test.ts`

**Interfaces:**
- Consumes: `runPipeline`; `RawFilesSchema` from `types.ts`; T3's `createTRPCRouter`, `publicProcedure`.
- Produces: `masterDataRouter` with a `process` mutation: input `RawFilesSchema`, output `PipelineResult`.

- [ ] **Step 1: Write the failing test (call the procedure directly via a caller)**

```ts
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
```

(If the T3 `createTRPCContext` signature differs, build the caller using the project's existing context helper as used in `src/server/api/trpc.ts`.)

- [ ] **Step 2: Run to verify fail**

```bash
pnpm test src/server/api/routers/__tests__/master-data.test.ts
# Expected: FAIL — masterData router not registered
```

- [ ] **Step 3: Implement the router + register it**

Create `src/server/api/routers/master-data.ts`:

```ts
import { createTRPCRouter, publicProcedure } from "~/server/api/trpc";
import { RawFilesSchema } from "~/server/tools/master-data/types";
import { runPipeline } from "~/server/tools/master-data/pipeline";

export const masterDataRouter = createTRPCRouter({
  process: publicProcedure
    .input(RawFilesSchema)
    .mutation(({ input }) => runPipeline(input)),
});
```

Modify `src/server/api/root.ts` — add `masterData: masterDataRouter` to `createTRPCRouter({ ... })` and import it.

- [ ] **Step 4: Run to verify pass**

```bash
pnpm test src/server/api/routers/__tests__/master-data.test.ts
# Expected: PASS
```

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat: trpc masterData.process mutation wrapping the pipeline"
```

---

### Task 17: Master Data Cleaner UI (upload → results → ZIP)

**Files:**
- Create: `src/app/(tools)/master-data/page.tsx` (client component)
- Create: `src/components/master-data/upload-zone.tsx`, `src/components/master-data/results-tabs.tsx`, `src/components/master-data/columns.tsx`
- Create: `src/lib/csv-export.ts`, `src/lib/zip-export.ts`
- Test: `src/lib/__tests__/csv-export.test.ts`

**Interfaces:**
- Consumes: `api.masterData.process` (tRPC React hook), `DataTable`, `StatusBadge`, `PageHeader`, `PipelineResult` type.
- Produces:
  - `toCsv(rows: Record<string, unknown>[]): string`
  - `buildOutputZip(result: PipelineResult): Promise<Blob>`

- [ ] **Step 1: Write the failing test for CSV export**

```ts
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
```

- [ ] **Step 2: Run to verify fail**

```bash
pnpm test src/lib/__tests__/csv-export.test.ts
# Expected: FAIL — module not found
```

- [ ] **Step 3: Implement csv-export.ts + zip-export.ts**

`src/lib/csv-export.ts`:

```ts
export function toCsv(rows: Record<string, unknown>[]): string {
  if (rows.length === 0) return "";
  const headers = Object.keys(rows[0]);
  const esc = (v: unknown) => {
    if (v == null) return "";
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [headers.join(",")];
  for (const row of rows) lines.push(headers.map((h) => esc(row[h])).join(","));
  return lines.join("\n");
}
```

`src/lib/zip-export.ts`:

```ts
import JSZip from "jszip";
import { toCsv } from "./csv-export";
import type { PipelineResult } from "~/server/tools/master-data/types";

export async function buildOutputZip(result: PipelineResult): Promise<Blob> {
  const zip = new JSZip();
  zip.file("master_customer.csv", toCsv(result.masterCustomer));
  zip.file("master_style.csv", toCsv(result.masterStyle));
  zip.file("master_material.csv", toCsv(result.masterMaterial));
  zip.file("crosswalk_ids.csv", toCsv(result.crosswalk));
  zip.file("fact_sales_clean.csv", toCsv(result.factSales));
  zip.file("fact_production_clean.csv", toCsv(result.factProduction));
  zip.file("fact_material_clean.csv", toCsv(result.factMaterial));
  zip.file("data_quality_report.md", result.dqReportMarkdown);
  return zip.generateAsync({ type: "blob" });
}
```

- [ ] **Step 4: Run to verify pass**

```bash
pnpm test src/lib/__tests__/csv-export.test.ts
# Expected: PASS
```

- [ ] **Step 5: Build the upload zone**

`src/components/master-data/upload-zone.tsx` (client): four labeled file inputs (Sales, Production, Material, Buyer Aliases). On file select, read text via `file.text()`, run `detectRole` on the parsed header to confirm/override the slot (show a small `StatusBadge` with the detected role; allow the user to reassign via a `Select`). Collect into `{ sales?, production?, material?, aliases? }`. A "Process" `Button` is enabled once at least one island + aliases are present; it calls the parent callback with the raw strings.

- [ ] **Step 6: Build the results tabs + columns**

`src/components/master-data/columns.tsx`: export `ColumnDef[]` arrays for each table (customers, styles, materials, crosswalk, sales, production, material facts, review queue). Numeric columns set `meta: { align: "right" }`. Crosswalk + review `confidence` renders via `StatusBadge` (tone `success` ≥0.9, `warning` 0.8–0.9, `danger` <0.8).

`src/components/master-data/results-tabs.tsx`: a `Tabs` with one `TabsContent` per table, each rendering `<DataTable columns={...} data={...} searchPlaceholder="Search…" pageSize={20} />`. Tabs: Customers · Styles · Materials · Crosswalk · Sales · Production · Material · Review queue · DQ report. The DQ report tab renders `result.dqReportMarkdown` in a `<pre className="whitespace-pre-wrap text-sm">`.

- [ ] **Step 7: Wire the page**

`src/app/(tools)/master-data/page.tsx` (client): `PageHeader` + `UploadZone`. On Process, call `const mutation = api.masterData.process.useMutation()`; show a loading state; on success store `result`, render `ResultsTabs`, and show a "Download ZIP" `Button` that calls `buildOutputZip(result)` then triggers a browser download (`URL.createObjectURL` + anchor click, filename `png-master-data-output.zip`). Surface `mutation.error` via a sonner `toast.error`.

- [ ] **Step 8: Manual verification**

```bash
pnpm dev
# Open /master-data. Upload the 4 CSVs from
# "/Users/tuanhungnguyen/Desktop/png-test /png_live_test/data/". Click Process.
# Expect: 6 customers, 8 styles, 6 materials; Review queue populated; DQ report rendered.
# Click "Download ZIP" -> open the zip -> 8 files present, master_style.csv has STYLE-0001..0008.
```

- [ ] **Step 9: Commit**

```bash
git add -A && git commit -m "feat: master data cleaner UI (upload, results tabs, zip download)"
```

---

### Task 18: Railway deployment + README

**Files:**
- Create: `Dockerfile`, `.dockerignore`
- Modify: `next.config.js` (enable `output: "standalone"`)
- Modify: `README.md`

**Interfaces:**
- Consumes: nothing.
- Produces: a container that runs `next start` on Railway's `$PORT`.

- [ ] **Step 1: Enable standalone output**

In `next.config.js`, add `output: "standalone"` to the config object.

- [ ] **Step 2: Add Dockerfile**

Mirror ezOTA's web Dockerfile (`/Users/tuanhungnguyen/Desktop/ezota/apps/web/Dockerfile`), simplified for a single app (no monorepo filters):

```dockerfile
FROM node:20-alpine AS base
RUN corepack enable
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

FROM base AS build
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN pnpm build

FROM base AS runner
ENV NODE_ENV=production
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
EXPOSE 3000
CMD ["node", "server.js"]
```

Create `.dockerignore`:

```
node_modules
.next
.git
docs
```

- [ ] **Step 3: Verify the container builds and serves**

```bash
cd "/Users/tuanhungnguyen/Desktop/png-test /png-tool-host"
docker build -t png-tool-host .
docker run --rm -p 3000:3000 png-tool-host
# Visit http://localhost:3000 — host home renders; /master-data works end to end.
```

- [ ] **Step 4: Write the README**

Replace `README.md` with: project summary, stack, `pnpm install` / `pnpm dev` / `pnpm test` / `pnpm build`, how to use the Master Data Cleaner (upload the 4 CSVs → Process → Download ZIP), the output bundle contents, and Railway deploy notes (connect repo, Railway auto-detects the Dockerfile, no env vars). Document the demo script: show the ST-1024 family collapsing to one `style_id` (Crosswalk tab, filter `1024`) and one messy record's match (Review queue).

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "chore: railway dockerfile + readme + standalone output"
```

---

## Self-Review

**1. Spec coverage**

- §3 decisions (TS engine, upload all 3 islands + aliases, one-shot, no auth/DB, CSV-only, ZIP) → Tasks 1, 12, 15–18. ✅
- §5 architecture/layout (registry, three layers, file paths) → Tasks 3, 4–16. ✅
- §6.1 roles → Task 12 `detectRole` + Task 13 column mapping. ✅
- §6.2 normalization (qty/price/date/currency/text/status/line/uom) → Task 5. ✅
- §6.3 customer resolution → Task 6. ✅
- §6.4 style resolution incl. DCT-4420 + bare-number guard → Task 7. ✅
- §6.5 buyer_po join key → Task 8. ✅
- §6.6 material resolution → Task 9. ✅
- §6.7 crosswalk row shape → Tasks 4 (type) + 13 (emission). ✅
- §6.8 dedupe → Task 11 + Task 15 wiring. ✅
- §6.9 confidence/thresholds/cross-signal → Task 10. ✅
- §7 outputs (ZIP bundle) → Task 17 `buildOutputZip`. ✅
- §8 UI (sidebar, upload, tabs, review, DQ) → Tasks 3, 17. ✅
- §9 error handling (no throw, quarantine) → Tasks 13 (review wiring) + 17 (toast). ✅
- §10 testing fixtures → Tasks 5–7, 15. ✅
- §11 Railway → Task 18. ✅

**2. Placeholder scan:** No "TBD"/"handle edge cases"/"similar to" — every code step has real code. ✅

**3. Type consistency:** `EntityMatch`, `CrosswalkRow`, `ReviewRow`, `PipelineResult`, `Resolvers`, `MasterCustomerRow/StyleRow/MaterialRow`, fact row types defined in Task 4 and reused verbatim in Tasks 6–17. Resolver factory shape `{ master, resolve }` consistent across Tasks 6/7/9. `parseBuyerPo` return `BuyerPo` consistent across Tasks 8/10/13. ✅

## Execution Handoff

(Parent will choose execution mode.)
