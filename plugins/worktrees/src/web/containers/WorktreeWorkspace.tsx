import { useCallback } from "react";
import { Group, Stack, Text } from "@mantine/core";
import { IconGitBranch } from "@tabler/icons-react";
import { BranchPushForm } from "../components/BranchPushForm.js";
import { WorktreesForm } from "../components/WorktreesForm.js";
import { useWorktrees } from "../stores/WorktreesProvider.js";

export function useWorktreeWorkspace() {
  const w = useWorktrees();
  const title = w.mode === "create" ? "New worktree" : w.mode === "move" ? "Move session to worktree" : w.push.phase !== "closed" ? "Push branch" : w.sessionFailure ? "New session" : null;
  const dismiss = w.dismiss;
  const closePush = w.push.close;
  const onClose = useCallback(() => { dismiss(); closePush(); }, [dismiss, closePush]);
  return title ? { title, onClose } : null;
}

export function WorktreeWorkspace() {
  const w = useWorktrees();
  const p = w.push;
  return <Stack gap="sm" p="lg">
    <Group gap="xs" wrap="nowrap" c="dimmed"><Text size="xs">{w.repository}</Text><IconGitBranch size={13} /><Text size="xs" truncate>{w.currentBranch}</Text></Group>
    {w.mode ? <WorktreesForm /> : p.phase !== "closed" ? <BranchPushForm phase={p.phase} destination={p.destination}
      branch={p.details?.sourceBranch ?? w.currentBranch} remotes={p.details?.remotes ?? []} firstPush={!p.details?.upstream}
      remote={p.remote} failure={p.failure?.message} blocked={!p.details?.sourceBranch || p.details.busy || !p.details.remotes.length || (!p.details.upstream && !p.remote)}
      onRemote={p.setRemote} onConfirm={p.confirm} /> : w.sessionFailure ? <Text role="alert" size="xs" c="red">{w.sessionFailure.message}</Text> : null}
  </Stack>;
}
