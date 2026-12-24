import { useState } from 'react';
import { Button, Modal, TextInput } from '@mantine/core';
import { IconCommand, IconFolder, IconGitBranch, IconMessage, IconSearch, IconSettings } from '@tabler/icons-react';

export type Entry = 'worktree' | 'new' | 'open' | 'settings' | 'review';
export type Scope = 'all' | 'open';
const entries = [
  { id: 'worktree', label: 'New worktree', group: 'Action', icon: IconGitBranch },
  { id: 'new', label: 'New session here', group: 'Action', icon: IconFolder },
  { id: 'open', label: 'Review session navigation', group: 'Session', icon: IconMessage },
  { id: 'settings', label: 'Open settings', group: 'Action', icon: IconSettings },
  { id: 'review', label: '/review', group: 'Pi command', icon: IconCommand },
] as const;

export function Launcher({ scope, onPick, onClose }: { scope: Scope; onPick(entry: Entry): void; onClose(): void }) {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const commandOnly = scope === 'all' && query.startsWith('/');
  const needle = query.trim().replace(/^\//, '').toLowerCase();
  const results = entries.filter(row => (!commandOnly || row.id === 'review') &&
    (scope !== 'open' || row.id !== 'review') && row.label.toLowerCase().includes(needle));
  return <Modal opened onClose={onClose} returnFocus={false} title={scope === 'all' ? 'Open anything' : 'Quick open'} size="sm">
    <form className="command-form" onSubmit={event => { event.preventDefault(); const entry = results[active]; if (entry) onPick(entry.id); }}>
      <TextInput data-autofocus aria-label="Search launcher" placeholder={scope === 'all' ? 'Find a session, action, or command' : 'Search'} leftSection={<IconSearch size={16}/>}
        value={query} onChange={event => { setQuery(event.currentTarget.value); setActive(0); }}
        onKeyDown={event => {
          if (!results.length || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return;
          event.preventDefault();
          setActive(index => (index + (event.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length);
        }}/>
      {results.map(({ id, label, icon: Icon, group }, index) => <Button key={id} type="button" className="launcher-row" aria-current={index === active || undefined}
        justify="space-between" variant={index === active ? 'light' : 'subtle'} color="gray" leftSection={<Icon size={16}/>} rightSection={<small>{group}</small>}
        onClick={() => onPick(id)}>{label}</Button>)}
      {!results.length && <span className="form-context">No matches</span>}
    </form>
  </Modal>;
}
