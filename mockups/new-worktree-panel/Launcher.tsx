import { useRef, useState } from 'react';
import { Button, Modal, SegmentedControl, TextInput } from '@mantine/core';
import { IconCommand, IconFolder, IconGitBranch, IconGitMerge, IconMessage, IconSearch, IconSettings, IconSwitchHorizontal, IconTrash, IconUpload } from '@tabler/icons-react';

export type Entry = 'worktree' | 'move' | 'merge' | 'main' | 'new' | 'push' | 'remove' | 'open' | 'folder' | 'checkout' | 'settings' | 'review';
export type Scope = 'all' | 'open';
const categories = ['All', 'Folders', 'Worktrees', 'Sessions', 'Actions'] as const;
type Category = typeof categories[number];
const choices = [
  { id: 'worktree', label: 'New worktree', group: 'Actions', icon: IconGitBranch, command: '/worktree', param: 'branch' },
  { id: 'move', label: 'Move session to worktree', group: 'Actions', icon: IconSwitchHorizontal, command: '/worktree-move', param: 'branch' },
  { id: 'merge', label: 'Merge worktree', group: 'Actions', icon: IconGitMerge, command: '/worktree-merge', confirm: true },
  { id: 'main', label: 'New in main', group: 'Actions', icon: IconFolder, command: '/worktree-main' },
  { id: 'new', label: 'New session in this worktree', group: 'Actions', icon: IconMessage, command: '/new' },
  { id: 'push', label: 'Push branch', group: 'Actions', icon: IconUpload, command: '/worktree-push', confirm: true },
  { id: 'remove', label: 'Remove worktree', group: 'Actions', icon: IconTrash, command: '/worktree-remove', confirm: true },
  { id: 'settings', label: 'Open settings', group: 'Actions', icon: IconSettings },
  { id: 'folder', label: 'pi-chat', group: 'Folders', icon: IconFolder },
  { id: 'checkout', label: 'feat/worktree-session-management', group: 'Worktrees', icon: IconGitBranch },
  { id: 'open', label: 'Review session navigation', group: 'Sessions', icon: IconMessage },
  { id: 'review', label: 'Review', group: 'Actions', icon: IconCommand, command: '/review', param: 'branch' },
] as const;
type Choice = { id: Entry; label: string; group: Exclude<Category, 'All'>; icon: typeof IconCommand; command?: string; param?: string; confirm?: boolean };
const entries: readonly Choice[] = choices;
const branches = ['main', 'feat/worktree-session-management'];

function contextFor(id: Entry, checkout: string) {
  if (id === 'worktree') return <>Starts from <code>main</code></>;
  if (id === 'move') return <>Conversation and draft move; uncommitted changes stay here.</>;
  if (id === 'merge') return <><code>{checkout}</code> → <code>main</code></>;
  if (id === 'push') return <><code>{checkout}</code> → <code>origin</code></>;
  if (id === 'remove') return <>Removes <code>{checkout}</code>. Keeps its branch and saved conversations.</>;
  return undefined;
}

export function Launcher({ scope, initial, slashFirst, noMain, checkout, onPick, onClose }: {
  scope: Scope; initial?: Entry; slashFirst: boolean; noMain: boolean; checkout: string; onPick(entry: Entry, argument?: string): void; onClose(): void;
}) {
  const first = entries.find(entry => entry.id === initial);
  const [query, setQuery] = useState(first?.command ? first.command + ' ' : slashFirst ? '/' : '');
  const [category, setCategory] = useState<Category>(slashFirst || initial ? 'Actions' : 'All');
  const previousSearch = useRef<{ query: string; category: Category } | undefined>(undefined);
  const [active, setActive] = useState(0);
  const [error, setError] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const slash = scope === 'all' && query.startsWith('/');
  const words = query.match(/^(\/\S+)(\s+)(.*)$/);
  const command = scope === 'all' && words ? entries.find(row => row.command === words[1]) : undefined;
  const argument = words?.[3]?.trim() ?? '';
  const needle = query.trim().toLowerCase();
  const matches = entries.filter(row => (scope === 'all' || row.id !== 'review') && (category === 'All' || row.group === category) &&
    (slash ? row.command?.startsWith(needle) : row.label.toLowerCase().includes(needle) || row.command?.includes(needle)));
  const suggestions = command?.id === 'review' ? branches.filter(branch => branch.includes(argument)) : [];
  const count = command ? suggestions.length : matches.length;
  const selected = matches[active];
  const blocked = command?.id === 'worktree' && noMain;
  const highlightedArgument = suggestions[active];
  const completesArgument = Boolean(highlightedArgument && highlightedArgument !== argument);

  function update(value: string) {
    setQuery(value);
    setActive(0);
    setError('');
  }
  function focusInput() {
    requestAnimationFrame(() => { const field = input.current; field?.focus(); if (field) field.setSelectionRange(field.value.length, field.value.length); });
  }
  function complete(row: Choice) {
    if (!row.command) return;
    previousSearch.current = { query, category };
    setCategory('Actions');
    update(row.command + ' ');
    focusInput();
  }
  function changeCategory(value: Category) {
    const search = command ? previousSearch.current?.query ?? '' : query;
    previousSearch.current = undefined;
    setCategory(value);
    update(value === 'Actions' ? search : search.replace(/^\/\s*/, ''));
    focusInput();
  }
  function backToSearch() {
    const previous = previousSearch.current;
    previousSearch.current = undefined;
    setCategory(previous?.category ?? 'Actions');
    update(previous?.query ?? (slashFirst ? '/' : ''));
  }
  function completeArgument(value: string) {
    if (!command?.command) return;
    update(command.command + ' ' + value);
    focusInput();
  }
  function pick(row: Choice) {
    if (scope === 'all' && (row.param || row.confirm)) complete(row);
    else onPick(row.id);
  }
  function execute() {
    if (!command) { if (selected) pick(selected); return; }
    if (blocked) return;
    if (completesArgument && highlightedArgument) { completeArgument(highlightedArgument); return; }
    if (command.param && !argument) { setError('Enter a branch name.'); return; }
    if (command.id === 'review' && !branches.includes(argument)) { setError('Choose a branch from the suggestions.'); return; }
    if ((command.id === 'worktree' || command.id === 'move') && (/\s/.test(argument) || branches.includes(argument))) {
      setError(branches.includes(argument) ? 'That branch already exists.' : 'Branch names cannot contain spaces.'); return;
    }
    onPick(command.id, argument || undefined);
  }
  const context = command && contextFor(command.id, checkout);
  return <Modal opened onClose={onClose} returnFocus={false} closeOnEscape={!command} transitionProps={{ duration: 0 }} title={scope === 'all' ? 'Open anything' : 'Quick open'} size="md">
    <form className="command-form" onSubmit={event => { event.preventDefault(); execute(); }}>
      <TextInput ref={input} data-autofocus aria-label="Search or enter a command" placeholder={scope === 'all' ? 'Find a session, action, or command' : 'Search'} leftSection={<IconSearch size={16}/>}
        value={query} onFocus={event => { if (event.currentTarget.value === '/') event.currentTarget.setSelectionRange(1, 1); }}
        onChange={event => {
          const value = event.currentTarget.value;
          if (scope === 'all' && value.startsWith('/') && !slash) setCategory('Actions');
          update(value);
        }} onKeyDown={event => {
          if (event.nativeEvent.isComposing) return;
          if (event.key === 'Escape' && command) { event.stopPropagation(); backToSearch(); }
          else if (event.key === 'Tab') {
            event.preventDefault();
            const step = event.shiftKey ? -1 : 1;
            changeCategory(categories[(categories.indexOf(category) + step + categories.length) % categories.length]!);
          } else if (count && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
            event.preventDefault(); setActive(index => (index + (event.key === 'ArrowDown' ? 1 : -1) + count) % count);
          }
        }}/>
      <SegmentedControl fullWidth size="xs" className="launcher-categories" aria-label="Result category" value={category}
        data={[...categories]} onChange={value => changeCategory(value as Category)}/>
      {!command && <div className="launcher-results">
        {matches.map((row, index) => {
          const { id, label, icon: Icon, group } = row;
          return <Button key={id} type="button" className="launcher-row" aria-current={index === active || undefined}
            justify="space-between" variant={index === active ? 'light' : 'subtle'} color="gray" leftSection={<Icon size={16}/>}
            rightSection={<small>{id === 'review' ? 'Pi command' : group}</small>}
            onClick={() => pick(row)}>{label}</Button>;
        })}
        {!matches.length && <span className="form-context">No matches</span>}
      </div>}
      {!command && <p className="form-context">Tab to cycle categories, Enter to select</p>}
      {command && <div className="command-detail">
        <div className="command-name"><strong>{command.label}</strong>{command.param && <code>&lt;{command.param}&gt;</code>}</div>
        {blocked ? <p className="form-context base-error" role="status">Local <code>main</code> not found.</p> : context && <p className="form-context">{context}</p>}
        {error && <p className="form-context base-error" role="alert">{error}</p>}
        {suggestions.map((value, index) => <Button key={value} type="button" fullWidth justify="start" variant={index === active ? 'light' : 'subtle'} color="gray"
          onClick={() => completeArgument(value)}>{value}</Button>)}
        <div className="command-footer"><span className="form-context">Tab to cycle categories</span>
          <Button type="submit" size="compact-sm" color="gray" variant="white" disabled={blocked}>{completesArgument ? 'Complete' : command.id === 'worktree' ? 'Create' : command.confirm ? 'Confirm' : 'Run'}</Button>
        </div>
      </div>}
    </form>
  </Modal>;
}
