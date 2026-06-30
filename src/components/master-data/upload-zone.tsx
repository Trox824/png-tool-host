"use client";

import { useRef, useState } from "react";
import { Button } from "~/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { StatusBadge } from "~/components/shared/status-badge";
import { detectRole } from "~/server/tools/master-data/parse";

type SlotKey = "sales" | "production" | "material" | "aliases";
type DetectedRole = "sales" | "production" | "material" | "aliases" | null;

interface SlotConfig {
  key: SlotKey;
  label: string;
  defaultRole: SlotKey;
}

const SLOTS: SlotConfig[] = [
  { key: "sales", label: "Sales", defaultRole: "sales" },
  { key: "production", label: "Production", defaultRole: "production" },
  { key: "material", label: "Material", defaultRole: "material" },
  { key: "aliases", label: "Buyer Aliases", defaultRole: "aliases" },
];

interface SlotState {
  text: string;
  detectedRole: DetectedRole;
  assignedRole: SlotKey;
  fileName: string;
}

interface UploadZoneProps {
  onProcess: (files: {
    sales?: string;
    production?: string;
    material?: string;
    aliases?: string;
  }) => void;
  isLoading: boolean;
}

function getFirstLineHeaders(text: string): string[] {
  const firstLine = text.split("\n")[0] ?? "";
  return firstLine.split(",").map((h) => h.trim().replace(/^"|"$/g, ""));
}

function toneName(role: DetectedRole): "success" | "warning" | "neutral" {
  if (role !== null) return "success";
  return "warning";
}

export function UploadZone({ onProcess, isLoading }: UploadZoneProps) {
  const [slots, setSlots] = useState<Partial<Record<SlotKey, SlotState>>>({});
  const inputRefs = useRef<Partial<Record<SlotKey, HTMLInputElement | null>>>({});

  async function handleFile(slotKey: SlotKey, file: File) {
    const text = await file.text();
    const headers = getFirstLineHeaders(text);
    const detected = detectRole(headers);
    setSlots((prev) => ({
      ...prev,
      [slotKey]: {
        text,
        detectedRole: detected,
        assignedRole: slotKey,
        fileName: file.name,
      },
    }));
  }

  function handleRoleChange(slotKey: SlotKey, newRole: SlotKey) {
    setSlots((prev) => {
      const existing = prev[slotKey];
      if (!existing) return prev;
      return {
        ...prev,
        [slotKey]: { ...existing, assignedRole: newRole },
      };
    });
  }

  function handleProcess() {
    const files: { sales?: string; production?: string; material?: string; aliases?: string } = {};
    for (const [, state] of Object.entries(slots)) {
      if (!state) continue;
      const role = state.assignedRole;
      if (role === "sales") files.sales = state.text;
      else if (role === "production") files.production = state.text;
      else if (role === "material") files.material = state.text;
      else if (role === "aliases") files.aliases = state.text;
    }
    onProcess(files);
  }

  const assignedMap: Record<string, string> = {};
  for (const [, state] of Object.entries(slots)) {
    if (state) assignedMap[state.assignedRole] = state.text;
  }

  const hasAliases = !!assignedMap.aliases;
  const hasIsland =
    !!assignedMap.sales ||
    !!assignedMap.production ||
    !!assignedMap.material;
  const canProcess = hasIsland && hasAliases && !isLoading;

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {SLOTS.map((slot) => {
          const state = slots[slot.key];
          return (
            <div
              key={slot.key}
              className="flex flex-col gap-2 rounded-lg border border-hairline bg-surface-1 p-4"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-ink">{slot.label}</span>
                {state && (
                  <StatusBadge tone={toneName(state.detectedRole)}>
                    {state.detectedRole ?? "unknown"}
                  </StatusBadge>
                )}
              </div>

              <label className="cursor-pointer">
                <input
                  ref={(el) => {
                    inputRefs.current[slot.key] = el;
                  }}
                  type="file"
                  accept=".csv,text/csv"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void handleFile(slot.key, file);
                  }}
                />
                <div className="flex h-20 items-center justify-center rounded-md border border-dashed border-hairline text-sm text-ink-subtle hover:border-ring hover:text-ink transition-colors">
                  {state ? (
                    <span className="truncate px-2">{state.fileName}</span>
                  ) : (
                    "Click to upload CSV"
                  )}
                </div>
              </label>

              {state && (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-ink-subtle">Assign as:</span>
                  <Select
                    value={state.assignedRole}
                    onValueChange={(v) =>
                      handleRoleChange(slot.key, v as SlotKey)
                    }
                  >
                    <SelectTrigger size="sm" className="h-7 w-32 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="sales">Sales</SelectItem>
                      <SelectItem value="production">Production</SelectItem>
                      <SelectItem value="material">Material</SelectItem>
                      <SelectItem value="aliases">Aliases</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="flex items-center gap-3">
        <Button onClick={handleProcess} disabled={!canProcess}>
          {isLoading ? "Processing…" : "Process"}
        </Button>
        {!hasAliases && Object.keys(slots).length > 0 && (
          <span className="text-sm text-ink-subtle">
            Buyer Aliases file required.
          </span>
        )}
        {!hasIsland && Object.keys(slots).length > 0 && (
          <span className="text-sm text-ink-subtle">
            At least one data file (Sales / Production / Material) required.
          </span>
        )}
      </div>
    </div>
  );
}
