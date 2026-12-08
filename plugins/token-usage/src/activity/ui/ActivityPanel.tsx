import { Loader, Text } from "@mantine/core";
import { IconActivity, IconAlertTriangle } from "@tabler/icons-react";
import type { ActivityQuery } from "../app/use-activity.js";
import { ActivityToolbar, type ActivityToolbarProps } from "./ActivityToolbar.js";
import { ActivityContent, type ActivityContentProps } from "./ActivityContent.js";

export interface ActivityPanelProps extends Omit<ActivityToolbarProps, "failed">, Omit<ActivityContentProps, "snapshot"> {
  state: ActivityQuery;
}
export function ActivityPanel(props: ActivityPanelProps) {
  const { state } = props;
  const empty = state.status === "ready" && state.value.totals.human + state.value.totals.assistant + state.value.totals.toolCalls === 0;
  return <div className="@container mx-auto flex min-h-0 w-full max-w-[1100px] flex-1 flex-col overflow-hidden">
    <div role="region" aria-label="Activity content" className="flex min-h-0 flex-1 flex-col gap-4 overflow-auto p-3.5 pb-2">
      <ActivityToolbar range={props.range} report={props.report} scope={props.scope} projects={props.projects} hasSession={props.hasSession} failed={state.status === "error"} onRange={props.onRange} onReport={props.onReport} onScope={props.onScope} onRefresh={props.onRefresh} />
      {state.status === "loading" ? <div role="status" aria-busy="true" className="flex flex-1 flex-col items-center justify-center gap-2 p-7"><Loader color="gray" size="sm" /><Text size="xs" c="dimmed">Loading activity</Text></div>
        : state.status === "error" ? <div role="alert" className="flex flex-1 flex-col items-center justify-center gap-2 p-7 text-center"><IconAlertTriangle size={22} /><Text size="sm">Could not read activity</Text><Text size="xs" c="dimmed">{state.message}</Text></div>
        : state.status === "noSession" || state.status === "noHistory" || empty ? <div className="flex flex-1 flex-col items-center justify-center gap-2 p-7 text-center text-(--mantine-color-dimmed)"><IconActivity size={22} /><Text size="sm">{state.status === "noSession" ? "No current session" : state.status === "noHistory" ? "No recorded activity yet" : "No activity in this range"}</Text></div>
        : state.status === "ready" && <ActivityContent key={`${props.report}:${props.range}:${props.scope}:${props.metric}:${props.dimension}:${state.value.generatedAt}`} snapshot={state.value} range={props.range} report={props.report} dimension={props.dimension} metric={props.metric} series={props.series} onDimension={props.onDimension} onMetric={props.onMetric} />}
    </div>
    {state.status === "ready" && <footer aria-label="Activity diagnostics" className="flex shrink-0 gap-3.5 border-t border-(--mantine-color-default-border) px-3.5 py-2.5 text-[10px] text-(--mantine-color-dimmed)">
      <span>{state.value.sessionCount} sessions</span><span>Updated {new Date(state.value.generatedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
    </footer>}
  </div>;
}
