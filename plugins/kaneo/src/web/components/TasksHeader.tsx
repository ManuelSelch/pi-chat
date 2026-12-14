import { ActionIcon } from "@mantine/core";
import { IconSettings } from "@tabler/icons-react";
import type { ReactNode } from "react";

export function TasksHeader({ disabled, refreshAction, onSettings }: { disabled: boolean; refreshAction: ReactNode; onSettings(): void }) {
  return <>
    {refreshAction}
    <ActionIcon aria-label="Repository mapping settings" variant="subtle" color="gray" size={28} disabled={disabled} onClick={onSettings}><IconSettings size={16}/></ActionIcon>
  </>;
}
