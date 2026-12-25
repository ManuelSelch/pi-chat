import { Button, Loader, Stack, Text } from "@mantine/core";
import { useKaneo } from "../stores/KaneoProvider.js";
import { TaskWorktree } from "./TaskWorktree.js";
import { MappingDialog } from "../components/MappingDialog.js";
import { ReadError } from "../components/ReadError.js";
import { TaskList } from "../components/TaskList.js";
import { BackButton, TaskDetails } from "../components/TaskDetails.js";

export function TasksContainer() {
  const state = useKaneo();
  let content;
  if (!state.sessionId) content = <Text size="sm" c="dimmed" p="md">Choose a session to browse tasks.</Text>;
  else if (state.loading) content = <Stack role="status" align="center" p="xl" gap="sm"><Loader size="sm"/><Text size="xs" c="dimmed">Loading tasks…</Text></Stack>;
  else if (state.readError) content = <ReadError error={state.readError} onRetry={() => { void state.refresh(); }}/>;
  else if (!state.mapping) content = <Stack align="center" p="xl" gap="sm"><Text size="sm" fw={600}>Connect this repository</Text><Text size="xs" c="dimmed" ta="center">Use one Kaneo project across all worktrees.</Text><Button size="xs" variant="light" onClick={state.openSettings}>Choose project</Button></Stack>;
  else if (state.selectedId) {
    const task = state.detail;
    if (task) content = <TaskDetails task={task} tab={state.tab} onTab={state.setTab} onBack={state.back}
      statuses={state.statuses} statusSaving={state.changingTaskId === task.id} statusDisabled={state.changingTaskId !== null}
      statusError={state.statusError?.taskId === task.id ? state.statusError.message : undefined}
      onChangeStatus={statusId => { void state.changeStatus(task, statusId); }}
      worktreeAction={state.sessionId && state.mapping && <TaskWorktree key={JSON.stringify([state.mapping.projectId, task.id])} host={state.host}
        sessionId={state.sessionId} projectId={state.mapping.projectId} task={task}/>}/>;
    else content = <div className="p-3"><BackButton onBack={state.back}/>{state.detailError ? <ReadError error={state.detailError} onRetry={() => { if (state.selectedId) void state.selectTask(state.selectedId); }}/> : state.detailLoading && <Text role="status" size="xs" p="md">Loading task…</Text>}</div>;
  } else content = <TaskList tasks={state.tasks} query={state.query} collapsed={state.collapsed} onSearch={state.setQuery} onToggle={state.toggleGroup}
    onSelect={id => { void state.selectTask(id); }} nextStatuses={state.nextStatuses} changingTaskId={state.changingTaskId} statusError={state.statusError}
    onChangeStatus={(task, statusId) => { void state.changeStatus(task, statusId); }}/>;
  return <section aria-label="Tasks" className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden">
    {content}
    <MappingDialog opened={state.dialog} repository={state.repository} workspaces={state.workspaces} projects={state.projects} workspaceId={state.workspaceId} projectId={state.projectId} loading={state.choicesLoading} projectsLoading={state.projectsLoading} saving={state.saving} error={state.settingsError} onWorkspace={state.changeWorkspace} onProject={state.setProjectId} onClose={state.closeSettings} onSave={() => { void state.save(); }} onRetry={state.retryChoices}/>
  </section>;
}
