import { useState } from "react";
import { SegmentedControl } from "@mantine/core";
import { IconHistory } from "@tabler/icons-react";
import type { ActivityRange, ActivitySnapshot } from "../contract.js";
import { activityCount, activityDuration, activityPercentage, activityRateSeries, activityTiming, maxActivitySeries, seriesTotal, type ActivityDimension, type ActivityMetric, type ActivityReport, type ActivitySeries } from "../domain/view.js";
import { StackedAreaChart } from "../../web/components/StackedAreaChart.js";
import { ActivityTotals } from "./ActivityTotals.js";
import { ActivityBreakdown } from "./ActivityBreakdown.js";
import { FailureRateBreakdown } from "./FailureRateBreakdown.js";
import { ContextContent } from "./ContextContent.js";

export interface ActivityContentProps {
  snapshot: ActivitySnapshot; range: ActivityRange; report: ActivityReport;
  dimension: ActivityDimension; metric: ActivityMetric; series: ActivitySeries[];
  onDimension(value: ActivityDimension): void; onMetric(value: ActivityMetric): void;
}
export function ActivityContent(props: ActivityContentProps) {
  const [active, setActive] = useState<number | null>(null);
  const { snapshot, range, report, series } = props;
  if (report === "context") return <ContextContent context={snapshot.context} range={range} buckets={snapshot.buckets} />;
  const timing = activityTiming(snapshot);
  const isRate = report === "tools" && props.metric === "rate";
  const rateSeries = isRate ? activityRateSeries(snapshot, props.dimension) : [];
  const formatValue = report === "duration" ? activityDuration : activityCount;
  const breakdownLabel = active === null ? "Total breakdown" : `${snapshot.buckets[active]} breakdown`;
  const chartProps = { range, buckets: snapshot.buckets, metric: "tokens" as const, activeIndex: active, onActiveChange: setActive };
  return <>
    <ActivityTotals totals={snapshot.totals} report={report} tools={snapshot.tools.length} timing={timing} />
    {report === "duration" && timing.unavailable && <div role="status" className="flex items-center gap-2 rounded-md border border-(--mantine-color-default-border) px-3 py-2 text-xs text-(--mantine-color-dimmed)">
      <IconHistory size={14} /><span>Timing not recorded</span>
    </div>}
    {report === "duration" && timing.unavailable ? null : <>
    <section className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <span className="text-[10px] tracking-[0.08em] text-(--mantine-color-dimmed) uppercase">{{ today: "Today", "7d": "Last 7 days", "30d": "Last 30 days", all: "All time" }[range]}</span>
        {report === "tools" && <SegmentedControl size="xs" aria-label="Tool metric" value={props.metric} onChange={value => props.onMetric(value as ActivityMetric)} data={[{ label: "Calls", value: "calls" }, { label: "Failure rate", value: "rate" }]} />}
      </div>
      {report === "tools" && <div className="flex justify-end"><SegmentedControl size="xs" aria-label="Group by" value={props.dimension} onChange={value => props.onDimension(value as ActivityDimension)} data={[{ label: "Tool", value: "tool" }, { label: "Project", value: "project" }]} /></div>}
      {isRate && rateSeries.length > maxActivitySeries && <span className="self-end text-[10px] text-(--mantine-color-dimmed)">
        Top {maxActivitySeries} projects by calls
      </span>}
      {isRate
        ? <StackedAreaChart {...chartProps} mode="lines" label="Activity failure rate" showScale showPoints hideReadout missingLabel="No calls"
            series={rateSeries.filter(entry => entry.charted).map(entry => ({ ...entry, total: entry.totalRate }))} formatValue={activityPercentage} />
        : report === "duration"
          ? <StackedAreaChart {...chartProps} mode="lines" label="Activity duration"
              series={series.map(entry => ({ ...entry, total: seriesTotal(entry.values) }))} formatValue={formatValue} />
          : <StackedAreaChart {...chartProps} label="Activity as stacked areas" series={series} formatValue={formatValue} />}
    </section>
    {isRate
      ? <FailureRateBreakdown series={rateSeries} bucket={active} label={breakdownLabel} />
      : <ActivityBreakdown series={series} bucket={active} label={breakdownLabel} formatValue={formatValue} />}
    </>}
  </>;
}
