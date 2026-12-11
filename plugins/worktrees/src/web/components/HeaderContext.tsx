import { Button } from "@mantine/core";
import { IconChevronDown, IconGitBranch } from "@tabler/icons-react";

/** Mouse entry to the same searchable actions used by the keyboard. */
export function HeaderContext({ branch, disabled, onOpen }: { branch: string; disabled: boolean; onOpen(): void }) {
  return <Button size="compact-xs" variant="subtle" color="gray" aria-label="Worktree actions" leftSection={<IconGitBranch size={14} />} rightSection={<IconChevronDown size={12} />} disabled={disabled} onClick={onOpen}>{branch || "Worktree"}</Button>;
}
