import { activityCount, activityPercentage, type ActivityRateSeries } from "../domain/view.js";

export function FailureRateBreakdown({ series, bucket, label }: {
  series: ActivityRateSeries[]; bucket: number | null; label: string;
}) {
  const rows = series.map(({ key, label, color, charted, buckets, total, values, totalRate }) => ({
    key, label, color, charted,
    counts: bucket === null ? total : buckets[bucket],
    rate: bucket === null ? totalRate : (values[bucket] ?? null),
  })).sort((a, b) => b.key === "__other__" ? -1 : a.key === "__other__" ? 1 : (b.rate ?? -1) - (a.rate ?? -1));

  return <section aria-label="Activity breakdown" className="flex flex-col gap-2">
    <span className="text-[10px] tracking-[0.08em] text-(--mantine-color-dimmed) uppercase">{label}</span>
    <ul className="m-0 flex list-none flex-col gap-3 p-0">
      {rows.map(({ key, label, color, charted, counts, rate }) => <li key={key} className="flex items-baseline justify-between gap-2 text-xs">
        <span className="flex min-w-0 items-center gap-2">{charted && <span className="inline-block size-2 shrink-0 rounded-xs" style={{ background: color }} />}<span className="truncate">{label}</span></span>
        <span className="flex shrink-0 items-baseline gap-2 tabular-nums">
          <span className="text-[10px] text-(--mantine-color-dimmed)">{counts?.calls
            ? <><span aria-hidden="true">{activityCount(counts.failed)} / {activityCount(counts.calls)}</span><span className="sr-only">{activityCount(counts.failed)} failed out of {activityCount(counts.calls)} calls</span></>
            : "No calls"}</span>
          <span>{rate === null ? "—" : activityPercentage(rate)}</span>
        </span>
      </li>)}
    </ul>
  </section>;
}
