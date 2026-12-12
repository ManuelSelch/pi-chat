import { useState } from 'react';
import { Button, Menu, Text } from '@mantine/core';
import { IconCheck, IconChevronDown, IconCircle, IconCircleCheck, IconCircleDashed, IconCircleHalf2 } from '@tabler/icons-react';
import { statuses, type Status } from './data';

const statusIcons = {
  Todo: IconCircle,
  'In progress': IconCircleHalf2,
  'In review': IconCheck,
  Backlog: IconCircleDashed,
  Done: IconCircleCheck,
};

export function StatusIcon({ status }: { status: Status }) {
  const Icon = statusIcons[status];
  return <Icon size={15} aria-hidden="true" className={`status status-${status.toLowerCase().replaceAll(' ', '-')}`}/>;
}

export function TaskStatusMenu({ status, onSave }: { status: Status; onSave(status: Status): Promise<void> }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);

  const changeStatus = async (next: Status) => {
    if (next === status || pending) return;
    setError(false);
    setPending(true);
    try {
      await onSave(next);
    } catch {
      setError(true);
    } finally {
      setPending(false);
    }
  };

  return <div data-element="Task status">
    <Menu position="bottom-start" width={164}>
      <Menu.Target>
        <Button size="compact-xs" variant="default" loading={pending} aria-label={`Change status: ${status}`}
          leftSection={<StatusIcon status={status}/>} rightSection={<IconChevronDown size={12} aria-hidden="true"/>}>
          {status}
        </Button>
      </Menu.Target>
      <Menu.Dropdown>
        {statuses.map(option => <Menu.Item key={option} leftSection={<StatusIcon status={option}/>}
          rightSection={option === status && <IconCheck size={14} aria-hidden="true"/>}
          aria-current={option === status ? 'true' : undefined} onClick={() => void changeStatus(option)}>
          {option}
        </Menu.Item>)}
      </Menu.Dropdown>
    </Menu>
    {error && <Text size="xs" c="red" role="alert" mt={4}>Couldn’t save status. Try again.</Text>}
  </div>;
}
