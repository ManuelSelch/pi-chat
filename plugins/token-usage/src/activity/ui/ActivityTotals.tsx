import type { ActivityTotals as Totals } from "../contract.js";
import { activityCount, activityDuration, type ActivityReport, type ActivityTiming } from "../domain/view.js";

export function Metric({ label, value, centered = false }: { label: string; value: string; centered?: boolean }) {
  return <div role="group" aria-label={label} className={`flex flex-col gap-px bg-(--mantine-color-default) px-3 py-2.5${centered ? " items-center text-center" : ""}`}>
    <span className="text-[17px] leading-tight font-semibold tabular-nums">{value}</span>
    <span className="text-[10px] tracking-[0.06em] text-(--mantine-color-dimmed) uppercase">{label}</span>
  </div>;
}
export function ActivityTotals({ totals, report, tools, timing }: { totals: Totals; report: ActivityReport; tools: number; timing: ActivityTiming }) {
  return <section aria-label="Activity totals" className={`grid grid-cols-2 gap-px overflow-hidden rounded-md border border-(--mantine-color-default-border) bg-(--mantine-color-default-border)${report === "duration" ? "" : " @min-[560px]:grid-cols-4"}`}>
    {report === "tools" ? <>
      <Metric label="Tool calls" value={activityCount(totals.toolCalls)} />
      <Metric label="Failed" value={activityCount(totals.failed)} />
      <Metric label="Failure rate" value={`${(totals.failed / Math.max(totals.toolCalls, 1) * 100).toFixed(1)}%`} />
      <Metric label="Tools" value={activityCount(tools)} />
    </> : report === "duration" ? <>
      <Metric centered label="Agent (model)" value={timing.agentAvailable ? activityDuration(timing.agent) : "—"} />
      <Metric centered label="Tool execution" value={timing.toolAvailable ? activityDuration(timing.tool) : "—"} />
    </> : <>
      <Metric label="Human messages" value={activityCount(totals.human)} />
      <Metric label="Assistant messages" value={activityCount(totals.assistant)} />
      <Metric label="Tool calls" value={activityCount(totals.toolCalls)} />
    </>}
  </section>;
}
