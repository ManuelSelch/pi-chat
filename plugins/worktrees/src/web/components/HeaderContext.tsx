import { Button, Menu, Popover, Text } from "@mantine/core";
import { IconArrowFork, IconChevronDown, IconGitBranch, IconGitMerge, IconMessagePlus, IconTrash } from "@tabler/icons-react";
import type { ReactNode } from "react";

interface HeaderContextProps {
  branch: string;
  disabled: boolean;
  primary: boolean;
  submitting: boolean;
  menuOpened: boolean;
  moveOpened: boolean;
  failure?: string;
  onMenuChange(opened: boolean): void;
  onClose(): void;
  onMove(): void;
  onFreshSession(checkout: "current" | "primary"): void;
  onLifecycle(action: "merge" | "remove"): void;
  children: ReactNode;
}

/** Branch actions and anchored Move form. */
export function HeaderContext(props: HeaderContextProps) {
  const errorOpened = Boolean(props.failure) && !props.menuOpened;
  const trigger = <Button size="compact-xs" variant="subtle" color="gray" aria-label="Worktree menu" leftSection={<IconGitBranch size={14} />} rightSection={<IconChevronDown size={12} />} disabled={props.disabled} onClick={props.moveOpened || errorOpened ? () => { if (props.moveOpened) props.onClose(); else props.onMenuChange(true); } : undefined}>{props.branch || "Worktree"}</Button>;

  if (props.moveOpened || errorOpened) return <Popover opened onChange={open => { if (!open) props.onClose(); }} position="bottom-start" width={320} shadow="md" returnFocus={false} closeOnClickOutside closeOnEscape>
    <Popover.Target>{trigger}</Popover.Target>
    <Popover.Dropdown>
      {props.moveOpened ? props.children : <Text role="alert" size="xs" c="red">{props.failure}</Text>}
    </Popover.Dropdown>
  </Popover>;

  return <Menu opened={props.menuOpened} onChange={props.onMenuChange} position="bottom-start" width={190} returnFocus={false}>
    <Menu.Target>{trigger}</Menu.Target>
    <Menu.Dropdown>
      <Menu.Item leftSection={<IconMessagePlus size={14} />} disabled={props.submitting} onClick={() => props.onFreshSession("current")}>New session</Menu.Item>
      <Menu.Item leftSection={<IconMessagePlus size={14} />} disabled={props.submitting} onClick={() => props.onFreshSession("primary")}>New in main</Menu.Item>
      <Menu.Item leftSection={<IconArrowFork size={14} />} disabled={props.submitting} onClick={props.onMove}>Move</Menu.Item>
      <Menu.Divider />
      <Menu.Item leftSection={<IconGitMerge size={14} />} disabled={props.disabled || props.primary || props.submitting} onClick={() => props.onLifecycle("merge")}>Merge</Menu.Item>
      <Menu.Item leftSection={<IconTrash size={14} />} color="red" disabled={props.disabled || props.primary || props.submitting} onClick={() => props.onLifecycle("remove")}>Remove</Menu.Item>
    </Menu.Dropdown>
  </Menu>;
}
