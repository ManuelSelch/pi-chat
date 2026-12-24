import { IconChartBar } from "@tabler/icons-react";
import type { ActivityContext, ActivityRange } from "../contract.js";
import { formatCost, formatCount, formatTokens } from "../../web/lib/format.js";
import { Metric } from "./ActivityTotals.js";
import { ContextHistogram } from "./ContextHistogram.js";
import { ContextLine } from "./ContextLine.js";

export function ContextContent({ context, range, buckets }: { context: ActivityContext; range: ActivityRange; buckets: string[] }) {
  const hasSamples = context.kind === "session" ? context.calls.length > 0 : context.sampled > 0;
  const tokens = (value: number | null | undefined) => value == null ? "—" : formatTokens(value);
  return <section aria-label="Context report" className="flex min-w-0 flex-col gap-4">
    {!hasSamples ? <div role="status" className="flex items-center gap-2 rounded-md border border-(--mantine-color-default-border) px-3 py-2 text-xs text-(--mantine-color-dimmed)">
      <IconChartBar size={15} /><span>No recorded context samples in this range</span>
    </div> : <>
      <div aria-label="Context totals" className="grid grid-cols-3 gap-px overflow-hidden rounded-md border border-(--mantine-color-default-border) bg-(--mantine-color-default-border)">
        {context.kind === "session" ? <>
          <Metric centered label="Peak input" value={tokens(context.peak)} />
          <Metric centered label="Latest input" value={tokens(context.calls.at(-1))} />
          <Metric centered label="Recorded cost" value={context.cost === null ? "—" : formatCost(context.cost)} />
        </> : <>
          <Metric centered label="Median peak" value={tokens(context.median)} />
          <Metric centered label="90th percentile peak" value={tokens(context.p90)} />
          <Metric centered label="Sessions sampled" value={formatCount(context.sampled)} />
        </>}
      </div>
      {context.kind === "session"
        ? <ContextLine range="all" buckets={context.calls.map((_, i) => `Call ${i + 1}`)} values={context.calls} />
        : <>
          <ContextHistogram distribution={context} />
          <ContextLine range={range} buckets={buckets} values={context.trend.map(period => period.mean)} sampleCounts={context.trend.map(period => period.count)} />
        </>}
    </>}
  </section>;
}
