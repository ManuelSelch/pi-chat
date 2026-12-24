import { Button, Group, Modal, Select, Stack, Text } from "@mantine/core";
import type { Choice, Failure } from "../stores/KaneoProvider.js";
import { errorTitle } from "./ReadError.js";

export interface MappingDialogProps {
  opened: boolean;
  repository: string;
  workspaces: Choice[];
  projects: Choice[];
  workspaceId: string | null;
  projectId: string | null;
  loading: boolean;
  projectsLoading: boolean;
  saving: boolean;
  error: Failure | null;
  onWorkspace(value: string | null): void;
  onProject(value: string | null): void;
  onClose(): void;
  onSave(): void;
  onRetry(): void;
}
export function MappingDialog(props: MappingDialogProps) {
  const segments = props.repository.split(/[\\/]/);
  while (segments.at(-1) === "") segments.pop();
  if (segments.at(-1) === ".git") segments.pop();
  const repositoryName = segments.at(-1) || props.repository;
  return <Modal opened={props.opened} onClose={props.onClose} title="Repository project" centered size="sm" closeOnEscape={!props.saving} closeOnClickOutside={!props.saving} withCloseButton={!props.saving}>
    <Stack gap="md">
      {props.repository && <Text size="sm" fw={600} className="break-words">{repositoryName}</Text>}
      <Select label="Workspace" placeholder={props.loading ? "Loading workspaces…" : "Choose workspace"} data={props.workspaces.map(item => ({ value: item.id, label: item.name }))} value={props.workspaceId} onChange={props.onWorkspace} disabled={props.loading || props.saving} allowDeselect={false}/>
      <Select label="Kaneo project" placeholder={props.projectsLoading ? "Loading projects…" : "Choose project"} data={props.projects.map(item => ({ value: item.id, label: item.name }))} value={props.projectId} onChange={props.onProject} disabled={!props.workspaceId || props.projectsLoading || props.saving} allowDeselect={false}/>
      {props.error && <div role="alert"><Text size="xs" fw={600}>{errorTitle(props.error)}</Text><Text size="xs" c="dimmed">{props.error.message}</Text><Button size="xs" variant="subtle" onClick={props.onRetry} disabled={props.saving}>Retry loading choices</Button></div>}
      <Group justify="flex-end" gap="xs"><Button size="xs" color="gray" variant="subtle" onClick={props.onClose} disabled={props.saving}>Cancel</Button><Button size="xs" onClick={props.onSave} loading={props.saving} disabled={!props.workspaceId || !props.projectId || props.loading || props.projectsLoading}>Save</Button></Group>
    </Stack>
  </Modal>;
}
