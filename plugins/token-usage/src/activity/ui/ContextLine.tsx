import { useState } from "react";
import type { ActivityRange } from "../contract.js";
import { StackedAreaChart } from "../../web/components/StackedAreaChart.js";
import { formatCount, formatTokens } from "../../web/lib/format.js";

interface ContextLineProps {
  range: ActivityRange;
  buckets: string[];
  values: (number | null)[];
  sampleCounts?: number[];
}

export function ContextLine({ range, buckets, values, sampleCounts }: ContextLineProps) {
  const [active, setActive] = useState<number | null>(null);
  const title = sampleCounts ? "Average session peak over time" : "Context by model call";
  const point = (index: number, separator: string) => {
    const value = values[index];
    if (value == null) return `${buckets[index]}: No sampled sessions`;
    const count = sampleCounts?.[index];
    return `${buckets[index]}: ${formatTokens(value)} tokens${count === undefined ? "" : `${separator}${formatCount(count)} ${count === 1 ? "session" : "sessions"}`}`;
  };
  return <section className="flex flex-col gap-2">
    <div className="flex items-center justify-between gap-2">
      <h3 className="text-[11px] font-medium tracking-wide uppercase">{title}</h3>
      <span className="text-[10px] text-(--mantine-color-dimmed) uppercase">Tokens</span>
    </div>
    <StackedAreaChart range={range} buckets={buckets} metric="tokens" mode="lines" label={title} showPoints showScale hideReadout
      series={[{ key: "context", label: title, color: "var(--mantine-color-blue-5)", values, total: null }]}
      formatValue={formatTokens} describePoint={index => point(index, ", ")} activeIndex={active} onActiveChange={setActive} />
    <p role="status" aria-label="Context chart value" className="min-h-4 text-[11px] text-(--mantine-color-dimmed)">
      {active === null ? sampleCounts ? "One peak per session, grouped by when the peak was recorded" : "Recorded model inputs in order" : point(active, " across ")}
    </p>
  </section>;
}
