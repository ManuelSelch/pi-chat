import { ActionIcon, UnstyledButton } from '@mantine/core';
import { IconArrowDown, IconCheck, IconCircle, IconCircleCheck, IconCircleDashed, IconCircleHalf2 } from '@tabler/icons-react';
import { nextStatus, type Status, type Task } from './data';

const statusIcons = {
  Todo: IconCircle,
  'In progress': IconCircleHalf2,
  'In review': IconCheck,
  Backlog: IconCircleDashed,
  Done: IconCircleCheck,
};

export function StatusMark({ status }: { status: Status }) {
  const Icon = statusIcons[status];
  return <Icon size={15} className="status-mark" data-status={status} aria-hidden="true" />;
}

export function TaskRow({ task, contextOnly, onOpen, onMove }: {
  task: Task;
  contextOnly: boolean;
  onOpen(): void;
  onMove(status: Status): void;
}) {
  const next = contextOnly ? undefined : nextStatus[task.status];
  const context = contextOnly ? `, parent task, ${task.status}` : task.parent ? `, ${task.status}` : '';
  return <div className={contextOnly ? 'task-row context-row' : 'task-row'} data-element={`${contextOnly ? 'Parent context' : 'Task'} ${task.id}`}>
    <UnstyledButton className="task-open" onClick={onOpen} aria-label={`${task.id} ${task.title}${context}`}>
      <span className="task-label">
        <span className="task-id">{task.id}</span>
        <span className="task-title">{task.title}</span>
      </span>
    </UnstyledButton>
    {next && <ActionIcon size={28} variant="subtle" color={next === 'Done' ? 'green' : 'gray'}
      aria-label={`Move ${task.id} to ${next}`} onClick={() => onMove(next)}>
      {next === 'Done' ? <IconCheck size={16} aria-hidden="true" /> : <IconArrowDown size={16} aria-hidden="true" />}
    </ActionIcon>}
  </div>;
}
