import { TasksHeader } from "../components/TasksHeader.js";
import { useKaneo } from "../stores/KaneoProvider.js";

export function TasksHeaderContainer() {
  const state = useKaneo();
  return <TasksHeader disabled={!state.sessionId} onRefresh={() => { void state.refresh(); }} onSettings={state.openSettings}/>;
}
