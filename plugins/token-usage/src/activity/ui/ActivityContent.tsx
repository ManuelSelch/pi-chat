import { useState } from "react";
import { SegmentedControl } from "@mantine/core";
import type { ActivityRange, ActivitySnapshot } from "../contract.js";
import { activityCount, type ActivityDimension, type ActivityMetric, type ActivityReport, type ActivitySeries } from "../domain/view.js";
import { StackedAreaChart } from "../../web/components/StackedAreaChart.js";
import { ActivityTotals } from "./ActivityTotals.js";
import { ActivityBreakdown } from "./ActivityBreakdown.js";

export interface ActivityContentProps {
  snapshot: ActivitySnapshot; range: ActivityRange; report: ActivityReport;
  dimension: ActivityDimension; metric: ActivityMetric; series: ActivitySeries[];
  onDimension(value: ActivityDimension): void; onMetric(value: ActivityMetric): void;
}
export function ActivityContent(props: ActivityContentProps) {
  const [active, setActive] = useState<number | null>(null);
  const { snapshot, range, report, series } = props;
  return <>
    <ActivityTotals totals={snapshot.totals} report={report} tools={snapshot.tools.length} />
    <section className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <span className="text-[10px] tracking-[0.08em] text-(--mantine-color-dimmed) uppercase">{{ today: "Today", "7d": "Last 7 days", "30d": "Last 30 days", all: "All time" }[range]}</span>
        {report === "tools" && <SegmentedControl size="xs" aria-label="Tool metric" value={props.metric} onChange={value => props.onMetric(value as ActivityMetric)} data={[{ label: "Calls", value: "calls" }, { label: "Failures", value: "failed" }]} />}
      </div>
      {report === "tools" && <div className="flex justify-end"><SegmentedControl size="xs" aria-label="Group by" value={props.dimension} onChange={value => props.onDimension(value as ActivityDimension)} data={[{ label: "Tool", value: "tool" }, { label: "Project", value: "project" }]} /></div>}
      <StackedAreaChart range={range} buckets={snapshot.buckets} series={series} metric="tokens" label="Activity as stacked areas" formatValue={activityCount} activeIndex={active} onActiveChange={setActive} />
    </section>
    <ActivityBreakdown series={series} bucket={active} label={active === null ? "Total breakdown" : `${snapshot.buckets[active]} breakdown`} />
  </>;
}
