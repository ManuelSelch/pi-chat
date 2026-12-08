import { Button, Popover } from "@mantine/core";
import { IconGitBranch } from "@tabler/icons-react";
import { useWorktrees } from "../stores/WorktreesProvider.js";
import { WorktreesForm } from "./WorktreesForm.js";

/** Replaces the default header fragment: the branch control opens the Move form. */
export function HeaderContext() {
  const w = useWorktrees();
  const opened = w.mode === "move";
  return <Popover opened={opened} onChange={open => { if (!open && opened) w.close(); }} position="bottom-start" width={320} shadow="md" returnFocus={false} closeOnClickOutside closeOnEscape>
    <Popover.Target>
      <Button size="compact-xs" variant="subtle" color="gray" aria-label="Worktree menu" leftSection={<IconGitBranch size={14} />} disabled={!w.sessionId} onClick={() => opened ? w.close() : w.open("move")}>{w.currentBranch || "Worktree"}</Button>
    </Popover.Target>
    <Popover.Dropdown>{opened && <div role="dialog" aria-label="Move session to worktree"><WorktreesForm /></div>}</Popover.Dropdown>
  </Popover>;
}
