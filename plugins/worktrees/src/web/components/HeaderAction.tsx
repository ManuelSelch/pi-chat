import { ActionIcon, Popover } from "@mantine/core";
import { IconPlus } from "@tabler/icons-react";
import { useWorktrees } from "../stores/WorktreesProvider.js";
import { WorktreesForm } from "./WorktreesForm.js";

/** Header plus: opens the approved creation popover anchored to itself. */
export function HeaderAction() {
  const w = useWorktrees();
  const opened = w.mode === "create";
  return <Popover opened={opened} onChange={open => { if (!open && opened) w.close(); }} position="bottom-end" width={320} shadow="md" trapFocus returnFocus closeOnClickOutside closeOnEscape>
    <Popover.Target>
      <ActionIcon size={28} variant="subtle" color="gray" aria-label="New worktree session" onClick={() => opened ? w.close() : w.open("create")}><IconPlus size={18} /></ActionIcon>
    </Popover.Target>
    <Popover.Dropdown role="dialog" aria-label="New worktree">{opened && <WorktreesForm />}</Popover.Dropdown>
  </Popover>;
}
