import { Button, Menu, Text } from "@mantine/core";
import { IconCheck, IconChevronDown } from "@tabler/icons-react";
import type { KaneoStatusOption, KaneoTask } from "../../contract.js";
import { StatusIcon } from "./StatusIcon.js";

export function TaskStatusMenu({ task, statuses, disabled, saving, onChange }: {
  task: KaneoTask;
  statuses: KaneoStatusOption[];
  disabled: boolean;
  saving: boolean;
  onChange(statusId: string): void;
}) {
  if (!statuses.some(option => option.statusId !== task.statusId))
    return <span className="flex items-center gap-1.5"><StatusIcon status={task.status}/><Text size="xs">{task.status}</Text></span>;
  return <Menu position="bottom-start" width={180}>
    <Menu.Target>
      <Button size="compact-xs" variant="default" disabled={disabled} loading={saving} aria-label={`Change status: ${task.status}`}
        leftSection={<StatusIcon status={task.status}/>} rightSection={<IconChevronDown size={12} aria-hidden="true"/>}>
        {task.status}
      </Button>
    </Menu.Target>
    <Menu.Dropdown>
      {statuses.map(option => <Menu.Item key={option.statusId}
        leftSection={<StatusIcon status={option.status}/>}
        rightSection={option.statusId === task.statusId && <IconCheck size={14} aria-hidden="true"/>}
        aria-current={option.statusId === task.statusId ? "true" : undefined}
        onClick={() => onChange(option.statusId)}>
        {option.name}
      </Menu.Item>)}
    </Menu.Dropdown>
  </Menu>;
}
