import { Button, Popover } from "@mantine/core";
import { IconGitBranch } from "@tabler/icons-react";
import { useWorktrees } from "../stores/WorktreesProvider.js";
import { WorktreesForm } from "./WorktreesForm.js";

/** Replaces the default header fragment with the branch menu and Move entry. */
export function HeaderContext() {
  const w = useWorktrees();
  const opened = w.mode === "move";
  return <Popover opened={opened} onChange={open => { if (!open && opened) w.close(); }} position="bottom-start" width={320} shadow="md" trapFocus returnFocus closeOnClickOutside closeOnEscape>
    <Popover.Target>
      <Button size="compact-xs" variant="subtle" color="gray" aria-label="Worktree menu" leftSection={<IconGitBranch size={14} />} onClick={() => opened ? w.close() : w.open("move")}>{w.currentBranch || "Worktree"}</Button>
    </Popover.Target>
    <Popover.Dropdown role="dialog" aria-label="Move session to worktree">
      {opened
        ? <WorktreesForm />
        : <Button fullWidth size="compact-xs" variant="subtle" color="gray" aria-label="Move to worktree" onClick={() => w.open("move")} disabled={!w.sessionId}>Move to worktree</Button>}
    </Popover.Dropdown>
  </Popover>;
}
