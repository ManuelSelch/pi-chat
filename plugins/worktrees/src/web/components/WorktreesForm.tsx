import { ActionIcon, Button, Group, Select, Text, TextInput } from "@mantine/core";
import { IconArrowRight, IconGitBranch } from "@tabler/icons-react";
import { useWorktrees } from "../stores/WorktreesProvider.js";

/** Minimal create/move form: branch, base, submit. No message, path or Cancel. */
export function WorktreesForm() {
  const w = useWorktrees();
  const move = w.mode === "move";
  const disabled = !w.branch.trim() || !w.base || w.busy || w.submitting;
  return <form aria-label={move ? "Move session to worktree" : "New worktree"} onSubmit={event => { event.preventDefault(); if (w.recovery) w.retry(); else w.submit(); }}>
    <TextInput data-autofocus autoFocus size="xs" aria-label="Branch name" placeholder="Branch name" value={w.branch} onChange={event => w.setBranch(event.currentTarget.value)} />
    {w.busy && <Text role="status" size="xs" c="dimmed">Wait for this session to finish before moving.</Text>}
    {w.failure && <Text role="alert" size="xs" c="red">{w.failure.message}</Text>}
    <Group gap="xs" wrap="nowrap" mt="xs">
      <IconGitBranch size={13} />
      <Text size="xs" c="dimmed">From</Text>
      <Select flex={1} miw={0} size="xs" aria-label="Base branch" value={w.base || null} onChange={value => w.setBase(value ?? "")} data={[...new Set([w.currentBranch, ...w.branches].filter(Boolean))]} allowDeselect={false} comboboxProps={{ withinPortal: false }} />
      {move
        ? <ActionIcon type="submit" size={28} variant="light" color="gray" aria-label={w.recovery ? "Retry setup and move session" : "Create worktree and move session"} disabled={disabled}><IconArrowRight size={16} /></ActionIcon>
        : <Button type="submit" size="compact-xs" color="gray" disabled={disabled}>{w.recovery ? "Retry setup" : "Create"}</Button>}
    </Group>
  </form>;
}
