import { ActionIcon } from "@mantine/core";
import { IconRefresh, IconSettings } from "@tabler/icons-react";

export function TasksHeader({ disabled, onRefresh, onSettings }: { disabled: boolean; onRefresh(): void; onSettings(): void }) {
  return <div role="group" aria-label="Task controls" className="flex items-center gap-0.5">
    <ActionIcon aria-label="Refresh tasks" variant="subtle" color="gray" size={28} disabled={disabled} onClick={onRefresh}><IconRefresh size={16}/></ActionIcon>
    <ActionIcon aria-label="Repository mapping settings" variant="subtle" color="gray" size={28} disabled={disabled} onClick={onSettings}><IconSettings size={16}/></ActionIcon>
  </div>;
}
