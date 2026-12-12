import { useState } from 'react';
import { ActionIcon, Text, UnstyledButton } from '@mantine/core';
import { IconArrowDown, IconCheck } from '@tabler/icons-react';
import type { Status, Task } from './data';

const nextStages: Partial<Record<Status, Status>> = {
  Todo: 'In progress',
  'In progress': 'In review',
  'In review': 'Done',
};

export function TaskRow({ task, onSelect, onSaveStatus }: {
  task: Task;
  onSelect(): void;
  onSaveStatus(status: Status): Promise<void>;
}) {
  const next = nextStages[task.status];
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);

  const advance = async () => {
    if (!next || pending) return;
    setError(false);
    setPending(true);
    try {
      await onSaveStatus(next);
    } catch {
      setError(true);
    } finally {
      setPending(false);
    }
  };

  return <div data-element={`Task ${task.id}`}>
    <div className="task-row-with-action">
      <UnstyledButton className="task-row" onClick={onSelect} disabled={pending}>
        <div className="task-row-meta"><span>{task.id}</span></div>
        <div className="task-row-title">{task.title}</div>
      </UnstyledButton>
      {next && <ActionIcon size={28} variant="subtle" color={next === 'Done' ? 'green' : 'gray'}
        loading={pending} aria-label={`Move ${task.id} to ${next}`} data-element={`Advance ${task.id}`}
        onClick={() => void advance()}>
        {next === 'Done' ? <IconCheck size={16} aria-hidden="true"/> : <IconArrowDown size={16} aria-hidden="true"/>}
      </ActionIcon>}
    </div>
    {error && <Text className="task-row-error" size="xs" c="red" role="alert">Couldn’t save status. Try again.</Text>}
  </div>;
}
