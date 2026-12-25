import { useState } from 'react';
import { ActionIcon, Alert, Button, Group, Modal, Stack, Text } from '@mantine/core';
import { IconAlertTriangle, IconArrowLeft, IconArrowRight, IconGitBranch } from '@tabler/icons-react';

export function MergeMockup() {
  const state = new URLSearchParams(location.search).get('state');
  const blocked = state === 'blocked';
  const [opened, setOpened] = useState(true);
  const [feedback, setFeedback] = useState<'idle' | 'merged' | 'error'>('idle');

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (blocked) return;
    if (state === 'error') {
      setFeedback('error');
      return;
    }
    setFeedback('merged');
    setOpened(false);
  }

  return <main className="mockup">
    <Stack align="center" gap="sm">
      {feedback === 'merged' && <Text role="status" size="sm">Merge simulated. Worktree kept.</Text>}
      <Button variant="default" size="xs" onClick={() => { setFeedback('idle'); setOpened(true); }}>Open merge popup</Button>
    </Stack>
    <Modal opened={opened} onClose={() => setOpened(false)} centered size="md" classNames={{ header: 'merge-header', content: 'merge-panel', body: 'merge-body' }}
      title={<Group gap="sm" wrap="nowrap">
        <ActionIcon aria-label="Back" variant="subtle" color="gray" onClick={() => setOpened(false)}><IconArrowLeft size={17} /></ActionIcon>
        <Text fw={500}>Merge worktree</Text>
      </Group>}>
      <form className="merge-form" onSubmit={submit} data-element="Merge confirmation">
        <div className="merge-route" data-element="Source and target branches">
          <IconGitBranch size={16} aria-hidden />
          <code>feat/notifications</code>
          <IconArrowRight size={16} aria-label="into" />
          <code>main</code>
        </div>
        <Button size="xs" type="submit" disabled={blocked} data-autofocus={!blocked || undefined} data-element="Merge button">Merge</Button>
        {blocked && <Alert className="merge-alert" color="yellow" icon={<IconAlertTriangle size={14} />}>The worktree has uncommitted changes. Commit or discard them before merging.</Alert>}
        {feedback === 'error' && <Alert className="merge-alert" color="red" role="alert">Merge conflict. No changes were applied.</Alert>}
      </form>
    </Modal>
  </main>;
}
