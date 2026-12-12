import { ActionIcon, VisuallyHidden } from '@mantine/core';
import { useClipboard } from '@mantine/hooks';
import { IconCheck, IconCopy } from '@tabler/icons-react';
import type { Task } from './data';

export function CopyWorktreeName({ task }: { task: Pick<Task, 'id' | 'title'> }) {
  const clipboard = useClipboard();
  const titleSlug = task.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const name = [task.id.toLowerCase(), titleSlug].filter(Boolean).join('-');

  return <>
    <ActionIcon aria-label="Copy suggested worktree name" data-element="Copy worktree name" variant="subtle" color="gray" size={28} onClick={() => clipboard.copy(name)}>
      {clipboard.copied ? <IconCheck size={15}/> : <IconCopy size={15}/>}
    </ActionIcon>
    <VisuallyHidden role="status">{clipboard.copied ? 'Worktree name copied' : ''}</VisuallyHidden>
    {clipboard.error && <span role="alert">Couldn’t copy</span>}
  </>;
}
