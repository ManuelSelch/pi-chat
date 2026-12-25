import { Alert, Button, Checkbox, Group, Stack, Text } from "@mantine/core";
import { IconAlertTriangle, IconArrowRight, IconGitBranch } from "@tabler/icons-react";
import type { WorktreeInspection } from "../../contract.js";

interface LifecycleConfirmationProps {
  action: "merge" | "remove";
  details?: WorktreeInspection;
  failure?: string;
  blocked: boolean;
  submitting: boolean;
  discard: boolean;
  onDiscard(value: boolean): void;
  onConfirm(): void;
}

/** Merge/removal confirmation; the host owns Git and archival, this only confirms intent. */
export function LifecycleConfirmation(props: LifecycleConfirmationProps) {
  const { action, details, failure, blocked, submitting, onConfirm } = props;
  if (!details) return failure
    ? <Alert role="alert" color="red" variant="light">{failure}</Alert>
    : <Text size="xs" c="dimmed">Reading the checkout…</Text>;

  const merge = action === "merge";
  return <Stack gap="sm">
    <Group justify="space-between" gap="xs">
      <Group gap="xs">
        <IconGitBranch size={14} aria-hidden />
        <Text size="sm" ff="monospace">{details.sourceBranch}</Text>
        {merge && <><IconArrowRight size={14} aria-label="into" /><Text size="sm" ff="monospace">{details.targetBranch}</Text></>}
      </Group>
      {merge && <Button size="xs" color="gray" autoFocus={!blocked} data-autofocus={!blocked || undefined}
        loading={submitting} disabled={blocked} onClick={onConfirm}>Merge</Button>}
    </Group>
    {!merge && !details.merged && <Alert color="yellow" variant="light" icon={<IconAlertTriangle size={14} />}>Not merged into {details.targetBranch}. The branch is kept.</Alert>}
    {details.busy && <Alert color="yellow" variant="light" icon={<IconAlertTriangle size={14} />}>A session in this worktree is working. Wait for it to finish.</Alert>}
    {merge && details.dirtySource && <Alert color="yellow" variant="light" icon={<IconAlertTriangle size={14} />}>The worktree has uncommitted changes. Commit or discard them before merging.</Alert>}
    {merge && details.dirtyTarget && <Alert color="yellow" variant="light" icon={<IconAlertTriangle size={14} />}>The primary checkout has uncommitted changes. Both checkouts must be clean to merge.</Alert>}
    {!merge && <>
      {details.dirtySource && <Alert color="red" variant="light" icon={<IconAlertTriangle size={14} />}>
        <Checkbox size="xs" color="red" label="Permanently discard these changes" checked={props.discard} onChange={event => props.onDiscard(event.currentTarget.checked)} />
      </Alert>}
      <Text size="xs" c="dimmed">Removing archives and closes all {details.sessions} {details.sessions === 1 ? "session" : "sessions"} in this worktree, and returns Home. The branch and saved conversations are kept.</Text>
    </>}
    {failure && <Alert role="alert" color="red" variant="light">{failure}</Alert>}
    {!merge && <Group justify="flex-end">
      <Button size="xs" color="red" variant="light" loading={submitting} disabled={blocked} onClick={onConfirm}>Remove</Button>
    </Group>}
  </Stack>;
}
