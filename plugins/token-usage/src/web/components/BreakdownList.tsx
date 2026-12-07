import { formatCost, formatTokens } from "../lib/format.js";
import type { RangeRow } from "../lib/usage-view.js";

export function BreakdownList({ rows }: { rows: RangeRow[] }) {
  return (
    <ul className="flex flex-col gap-2.5">
      {rows.map((row) => (
        <li key={row.key} className="flex flex-col gap-1.5">
          <div className="flex items-baseline justify-between gap-2.5">
            <span className="flex min-w-0 items-center gap-1.5 truncate text-xs">
              <span className="size-2 shrink-0 rounded-[2px]" style={{ background: row.color }} />
              {row.label}
              {row.sublabel && <span className="text-[10px] text-(--mantine-color-dimmed)">{row.sublabel}</span>}
            </span>
            <span className="flex shrink-0 gap-2.5 text-[11px] tabular-nums">
              <span className="text-(--mantine-color-text)">{formatTokens(row.total)}</span>
              <span className="text-(--mantine-color-dimmed)">{formatCost(row.cost)}</span>
            </span>
          </div>
          <div className="h-1 overflow-hidden rounded-full bg-(--mantine-color-default-hover)" role="img" aria-label={`${row.label} share`}>
            <div className="h-full rounded-full" style={{ width: `${Math.max(row.share * 100, 1.5)}%`, background: row.color }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
