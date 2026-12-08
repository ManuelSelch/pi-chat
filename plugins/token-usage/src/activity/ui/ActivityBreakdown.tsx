import { activityCount, seriesTotal, type ActivitySeries } from "../domain/view.js";

export function ActivityBreakdown({ series, bucket, label, formatValue = activityCount }: { series: ActivitySeries[]; bucket: number | null; label: string; formatValue?(value: number): string }) {
  const rows = series.map(entry => ({ ...entry, value: bucket === null ? seriesTotal(entry.values) : (entry.values[bucket] ?? 0) }))
    .sort((a, b) => a.key === "__other__" ? 1 : b.key === "__other__" ? -1 : b.value - a.value);
  const maximum = Math.max(...rows.map(row => row.value), 1);
  return <section aria-label="Activity breakdown" className="flex flex-col gap-2">
    <span className="text-[10px] tracking-[0.08em] text-(--mantine-color-dimmed) uppercase">{label}</span>
    <ul className="m-0 flex list-none flex-col gap-3 p-0">
      {rows.map(row => <li key={row.key} className="flex flex-col gap-1">
        <div className="flex items-baseline justify-between gap-2 text-xs">
          <span className="flex min-w-0 items-center gap-2"><span className="inline-block size-2 shrink-0 rounded-xs" style={{ background: row.color }} /><span className="truncate">{row.label}</span></span>
          <span className="shrink-0 tabular-nums">{formatValue(row.value)}</span>
        </div>
        <div className="h-1 overflow-hidden rounded-sm bg-(--mantine-color-default-hover)" aria-hidden="true">
          <div className="h-full rounded-sm" style={{ width: `${row.value / maximum * 100}%`, background: row.color }} />
        </div>
      </li>)}
    </ul>
  </section>;
}
