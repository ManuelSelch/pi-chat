import type { ReactNode } from "react";
import type { PluginToolbarControls } from "@manuelselch/pi-sdk/plugins";
import { TasksHeader } from "../components/TasksHeader.js";
import { useKaneo } from "../stores/KaneoProvider.js";

export function TasksHeaderContainer({ RefreshAction }: PluginToolbarControls<ReactNode>) {
  const state = useKaneo();
  const disabled = !state.sessionId || state.changingTaskId !== null;
  return <TasksHeader disabled={disabled} onSettings={state.openSettings}
    refreshAction={<RefreshAction label="Refresh tasks" retryLabel="Retry tasks" disabled={disabled}
      state={state.loading ? "loading" : state.readError ? "error" : "idle"} onRefresh={() => { void state.refresh(); }}/>} />;
}
