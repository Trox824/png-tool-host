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
      <Link
        href="/"
        className="mb-3 px-2 py-1 text-sm font-semibold text-ink"
      >
        PNG Tool Host
      </Link>
      {TOOLS.map((t) => {
        const IconCandidate = Icons[t.icon as keyof typeof Icons];
        const Icon = (
          typeof IconCandidate === "function" ? IconCandidate : Icons.Box
        ) as Icons.LucideIcon;
        const active = pathname.startsWith(t.route);
        const disabled = t.status === "coming-soon";
        const inner = (
          <span
            className={cn(
              "flex items-center gap-2 rounded-md px-2 py-1.5 text-sm",
              active
                ? "bg-surface-3 text-ink"
                : "text-ink-subtle hover:bg-surface-2 hover:text-ink",
              disabled && "pointer-events-none opacity-60",
            )}
          >
            <Icon className="h-4 w-4" />
            {t.name}
            {disabled && (
              <span className="ml-auto">
                <StatusBadge tone="neutral">Soon</StatusBadge>
              </span>
            )}
          </span>
        );
        return disabled ? (
          <div key={t.id}>{inner}</div>
        ) : (
          <Link key={t.id} href={t.route}>
            {inner}
          </Link>
        );
      })}
    </aside>
  );
}
