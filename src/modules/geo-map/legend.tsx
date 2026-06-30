import { ZONE_COLORS } from "./wage-palette";

export function Legend({ mode }: { mode: "wage" | "population" }) {
  return (
    <div className="absolute bottom-4 left-3 z-[1000] rounded-md bg-canvas/90 p-3 text-xs shadow">
      {mode === "wage" ? (
        <>
          <div className="mb-1 font-medium">Minimum wage zone</div>
          {(["I", "II", "III", "IV"] as const).map((z) => (
            <div key={z} className="flex items-center gap-2">
              <span className="inline-block h-3 w-3 rounded-sm" style={{ background: ZONE_COLORS[z] }} />
              <span>Vùng {z}</span>
            </div>
          ))}
        </>
      ) : (
        <>
          <div className="mb-1 font-medium">Population</div>
          <div>pale → dark = low → high</div>
        </>
      )}
    </div>
  );
}
