import { useState, type ReactNode } from "react";
import type { PluginSidePanelProps } from "@manuelselch/pi-sdk/plugins";
import type { ActivityRange } from "../contract.js";
import { useActivity } from "../app/use-activity.js";
import { activitySeries, type ActivityDimension, type ActivityMetric, type ActivityReport } from "../domain/view.js";
import { ActivityPanel } from "./ActivityPanel.js";

export function ActivityContainer({ renderToolbar, RefreshAction }: PluginSidePanelProps<ReactNode>) {
  const [range, setRange] = useState<ActivityRange>("7d");
  const [report, setReport] = useState<ActivityReport>("tools");
  const [scope, setScope] = useState("all");
  const [dimension, setDimension] = useState<ActivityDimension>("tool");
  const [metric, setMetric] = useState<ActivityMetric>("calls");
  const activity = useActivity(scope, range);
  const series = activity.state.status === "ready" ? activitySeries(activity.state.value, report, dimension, metric) : [];
  const status = activity.state.status;
  return <>
    {renderToolbar(<RefreshAction label="Refresh activity" retryLabel="Retry activity" disabled={!activity.canRefresh}
      state={activity.canRefresh && (status === "loading" || status === "error") ? status : "idle"} onRefresh={activity.refresh}/>)}
    <ActivityPanel state={activity.state} range={range} report={report} scope={scope}
      dimension={dimension} metric={metric} series={series} projects={activity.projects} hasSession={activity.hasSession}
      onRange={setRange} onReport={setReport} onScope={setScope} onDimension={setDimension} onMetric={setMetric}/>
  </>;
}
