import { Alert, Button, Checkbox, Group, Modal, Stack, Text } from "@mantine/core";
import { IconAlertTriangle, IconArrowRight, IconGitBranch } from "@tabler/icons-react";
import type { WorktreeInspection } from "../../contract.js";

interface LifecycleDialogProps {
  action: "merge" | "remove" | undefined;
  details?: WorktreeInspection;
  failure?: string;
  blocked: boolean;
  submitting: boolean;
  removeAfterMerge: boolean;
  discard: boolean;
  onRemoveAfterMerge(value: boolean): void;
  onDiscard(value: boolean): void;
  onConfirm(): void;
  onClose(): void;
}

function consequence(action: "merge" | "remove", details: WorktreeInspection, removeAfterMerge: boolean): string {
  if (action === "merge" && !removeAfterMerge) return "This session is archived and closed, and you return Home. The worktree and its other sessions stay.";
  const sessions = `${details.sessions} ${details.sessions === 1 ? "session" : "sessions"}`;
  return `${action === "merge" ? "Merging and removing" : "Removing"} archives and closes all ${sessions} in this worktree, and returns Home. The branch and saved conversations are kept.`;
}

/** Merge/removal confirmation; the host owns Git and archival, this only confirms intent. */
export function LifecycleDialog(props: LifecycleDialogProps) {
  const { action, details } = props;
  if (!action) return null;
  return <Modal opened title={action === "merge" ? "Merge worktree" : "Remove worktree"} onClose={props.onClose} centered>
    {details ? <Stack gap="sm">
      <Group gap="xs"><IconGitBranch size={14} /><Text size="sm" ff="monospace">{details.sourceBranch}</Text>
        {action === "merge" && <><IconArrowRight size={14} /><Text size="sm" ff="monospace">{details.targetBranch}</Text></>}</Group>
      {action === "merge" && <Text size="xs" c="dimmed">{details.commits} commits, {details.files} files</Text>}
      {action === "remove" && !details.merged && <Alert color="yellow" variant="light" icon={<IconAlertTriangle size={14} />}>Not merged into {details.targetBranch}. The branch is kept.</Alert>}
      {details.busy && <Alert color="yellow" variant="light" icon={<IconAlertTriangle size={14} />}>A session in this worktree is working. Wait for it to finish.</Alert>}
      {action === "merge" && details.dirtySource && <Alert color="yellow" variant="light" icon={<IconAlertTriangle size={14} />}>The worktree has uncommitted changes. Commit or discard them before merging.</Alert>}
      {action === "merge" && details.dirtyTarget && <Alert color="yellow" variant="light" icon={<IconAlertTriangle size={14} />}>The primary checkout has uncommitted changes. Both checkouts must be clean to merge.</Alert>}
      {action === "remove" && details.dirtySource && <Alert color="red" variant="light" icon={<IconAlertTriangle size={14} />}>
        <Checkbox size="xs" color="red" label="Permanently discard these changes" checked={props.discard} onChange={event => props.onDiscard(event.currentTarget.checked)} />
      </Alert>}
      {action === "merge" && <Checkbox size="xs" label="Remove worktree after merging" checked={props.removeAfterMerge} onChange={event => props.onRemoveAfterMerge(event.currentTarget.checked)} />}
      <Text size="xs" c="dimmed">{consequence(action, details, props.removeAfterMerge)}</Text>
      {props.failure && <Alert role="alert" color="red" variant="light">{props.failure}</Alert>}
      <Group justify="flex-end">
        <Button size="xs" color={action === "remove" ? "red" : "gray"} variant={action === "remove" ? "light" : "filled"} loading={props.submitting} disabled={props.blocked} onClick={props.onConfirm}>
          {action === "merge" ? props.removeAfterMerge ? "Merge & remove" : "Merge" : "Remove"}
        </Button>
      </Group>
    </Stack> : props.failure
      ? <Alert role="alert" color="red" variant="light">{props.failure}</Alert>
      : <Text size="xs" c="dimmed">Reading the checkout…</Text>}
  </Modal>;
}
