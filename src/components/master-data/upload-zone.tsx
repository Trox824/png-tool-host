"use client";

import { useRef, useState } from "react";
import { Upload, Check, Circle } from "lucide-react";
import { cn } from "~/lib/utils";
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

interface FileItem {
  id: string;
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

function toneName(role: DetectedRole): "success" | "warning" {
  return role !== null ? "success" : "warning";
}

const EXPECTED: {
  key: SlotKey;
  label: string;
  hint: string;
  required: "always" | "one-of";
}[] = [
  {
    key: "sales",
    label: "Sales orders",
    hint: "has sales_order_no",
    required: "one-of",
  },
  {
    key: "production",
    label: "Production orders",
    hint: "has prod_order_no",
    required: "one-of",
  },
  {
    key: "material",
    label: "Material purchases",
    hint: "has material_po_no",
    required: "one-of",
  },
  {
    key: "aliases",
    label: "Buyer aliases",
    hint: "has canonical_customer + alias",
    required: "always",
  },
];

let _idCounter = 0;
function nextId(): string {
  return `file-${++_idCounter}`;
}

export function UploadZone({ onProcess, isLoading }: UploadZoneProps) {
  const [fileItems, setFileItems] = useState<FileItem[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  async function handleFiles(fileList: FileList) {
    const newItems: FileItem[] = [];
    for (const file of Array.from(fileList)) {
      const text = await file.text();
      const headers = getFirstLineHeaders(text);
      const detected = detectRole(headers);
      newItems.push({
        id: nextId(),
        text,
        detectedRole: detected,
        assignedRole: detected ?? "sales",
        fileName: file.name,
      });
    }
    // Merge by filename: re-picking the same file replaces it, new files are appended
    setFileItems((prev) => {
      const map = new Map(prev.map((item) => [item.fileName, item]));
      for (const item of newItems) {
        map.set(item.fileName, item);
      }
      return Array.from(map.values());
    });
  }

  function handleRoleChange(id: string, newRole: SlotKey) {
    setFileItems((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, assignedRole: newRole } : item,
      ),
    );
  }

  function handleProcess() {
    const files: {
      sales?: string;
      production?: string;
      material?: string;
      aliases?: string;
    } = {};
    // Later items in the list win for duplicate roles (consistent with "last one wins" spec)
    for (const item of fileItems) {
      const role = item.assignedRole;
      if (role === "sales") files.sales = item.text;
      else if (role === "production") files.production = item.text;
      else if (role === "material") files.material = item.text;
      else if (role === "aliases") files.aliases = item.text;
    }
    onProcess(files);
  }

  // Count how many files are assigned to each role to detect duplicates
  const roleCount: Record<SlotKey, number> = {
    sales: 0,
    production: 0,
    material: 0,
    aliases: 0,
  };
  for (const item of fileItems) {
    roleCount[item.assignedRole]++;
  }
  const duplicateRoles = new Set<SlotKey>(
    (Object.entries(roleCount) as [SlotKey, number][])
      .filter(([, count]) => count > 1)
      .map(([role]) => role),
  );

  const hasAliases = roleCount.aliases > 0;
  const hasIsland =
    roleCount.sales > 0 || roleCount.production > 0 || roleCount.material > 0;
  const canProcess = hasIsland && hasAliases && !isLoading;

  return (
    <div className="flex flex-col gap-6">
      <input
        ref={inputRef}
        type="file"
        multiple
        accept=".csv,text/csv"
        className="hidden"
        onChange={(e) => {
          const files = e.target.files;
          if (files && files.length > 0) {
            void handleFiles(files);
          }
          // Reset value so the same files can be re-picked
          e.target.value = "";
        }}
      />

      <div
        role="button"
        tabIndex={0}
        onClick={() => !isLoading && inputRef.current?.click()}
        onKeyDown={(e) => {
          if ((e.key === "Enter" || e.key === " ") && !isLoading) {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          if (!isLoading) setIsDragging(true);
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          setIsDragging(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          if (isLoading) return;
          const files = e.dataTransfer.files;
          if (files && files.length > 0) void handleFiles(files);
        }}
        className={cn(
          "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors",
          isDragging
            ? "border-primary bg-primary/5"
            : "border-hairline bg-surface-1 hover:border-ink-subtle",
          isLoading && "cursor-not-allowed opacity-60",
        )}
      >
        <Upload className="size-6 text-ink-subtle" />
        <span className="text-sm font-medium text-ink">
          Drop CSV files here, or click to browse
        </span>
        <span className="text-xs text-ink-subtle">
          {fileItems.length === 0
            ? "Role is detected automatically from each file's columns."
            : `${fileItems.length} file${fileItems.length !== 1 ? "s" : ""} added — drop or click to add more.`}
        </span>
      </div>

      <div className="flex flex-col gap-2 rounded-lg border border-hairline bg-surface-1 px-4 py-3">
        <span className="text-xs font-medium text-ink-subtle">
          Expected files
        </span>
        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
          {EXPECTED.map((exp) => {
            const present = roleCount[exp.key] > 0;
            return (
              <div key={exp.key} className="flex items-center gap-2 text-sm">
                {present ? (
                  <Check className="size-4 shrink-0 text-success" />
                ) : (
                  <Circle className="size-4 shrink-0 text-ink-subtle/50" />
                )}
                <span className={present ? "text-ink" : "text-ink-subtle"}>
                  {exp.label}
                </span>
                <span className="text-xs text-ink-subtle">
                  ({exp.hint})
                </span>
                {exp.required === "always" && (
                  <span className="text-xs text-warning">required</span>
                )}
              </div>
            );
          })}
        </div>
        <span className="text-xs text-ink-subtle">
          Buyer aliases required; at least one of Sales / Production / Material.
        </span>
      </div>

      {fileItems.length > 0 && (
        <div className="flex flex-col gap-2">
          {fileItems.map((item) => (
            <div
              key={item.id}
              className="flex flex-wrap items-center gap-3 rounded-lg border border-hairline bg-surface-1 px-4 py-3"
            >
              <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink">
                {item.fileName}
              </span>

              <StatusBadge tone={toneName(item.detectedRole)}>
                {item.detectedRole ?? "unknown"}
              </StatusBadge>

              <div className="flex items-center gap-2">
                <span className="text-xs text-ink-subtle">Assign as:</span>
                <Select
                  value={item.assignedRole}
                  onValueChange={(v) =>
                    handleRoleChange(item.id, v as SlotKey)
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

              {duplicateRoles.has(item.assignedRole) && (
                <span className="text-xs text-warning">
                  Duplicate role — last file wins.
                </span>
              )}
            </div>
          ))}
        </div>
      )}

      <div className="flex items-center gap-3">
        <Button onClick={handleProcess} disabled={!canProcess}>
          {isLoading ? "Processing…" : "Process"}
        </Button>
        {fileItems.length > 0 && !hasAliases && (
          <span className="text-sm text-ink-subtle">
            Buyer Aliases file required.
          </span>
        )}
        {fileItems.length > 0 && !hasIsland && (
          <span className="text-sm text-ink-subtle">
            At least one data file (Sales / Production / Material) required.
          </span>
        )}
      </div>
    </div>
  );
}
