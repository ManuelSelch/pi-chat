import { ActionIcon, SegmentedControl } from "@mantine/core";
import { IconRefresh } from "@tabler/icons-react";
import type { ActivityRange } from "../contract.js";
import type { ActivityReport } from "../domain/view.js";
import { ProjectScopePicker } from "./ProjectScopePicker.js";

export interface ActivityToolbarProps {
  range: ActivityRange; report: ActivityReport; scope: string;
  projects: { key: string; label: string }[]; hasSession: boolean; failed: boolean;
  onRange(value: ActivityRange): void; onReport(value: ActivityReport): void;
  onScope(value: string): void; onRefresh(): void;
}
export function ActivityToolbar(props: ActivityToolbarProps) {
  return <>
    <div className="flex flex-wrap items-center justify-between gap-2.5">
      <SegmentedControl size="xs" aria-label="Activity report" value={props.report} onChange={value => props.onReport(value as ActivityReport)} data={[{ label: "Tools", value: "tools" }, { label: "Duration", value: "duration" }, { label: "Messages", value: "messages" }]} />
      <ActionIcon variant="subtle" color="gray" aria-label={props.failed ? "Retry activity" : "Refresh activity"} onClick={props.onRefresh}><IconRefresh size={16} /></ActionIcon>
    </div>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <SegmentedControl size="xs" aria-label="Time range" value={props.range} onChange={value => props.onRange(value as ActivityRange)} data={[{ label: "Today", value: "today" }, { label: "7d", value: "7d" }, { label: "30d", value: "30d" }, { label: "All", value: "all" }]} />
      <ProjectScopePicker value={props.scope} projects={props.projects} hasSession={props.hasSession} onChange={props.onScope} />
    </div>
  </>;
}
