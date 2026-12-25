import { useId, useRef, useState } from 'react';
import { TextInput } from '@mantine/core';
import { IconCheck, IconFolder, IconGitBranch, IconSearch } from '@tabler/icons-react';

export type PickerItem = { value: string; detail?: string };
export type PickerGroup = { label: string; items: PickerItem[] };

export function Picker({ kind, groups, current, onSelect }: { kind: 'Repository' | 'Base branch'; groups: PickerGroup[]; current: string; onSelect(value: string): void }) {
  const [query, setQuery] = useState('');
  const [cursor, setCursor] = useState(0);
  const id = useId();
  const list = useRef<HTMLDivElement>(null);
  const terms = query.toLowerCase().trim().split(/\s+/);
  const results = groups.map(group => ({ ...group, items: group.items.filter(item => terms.every(term => `${item.value} ${item.detail ?? ''} ${group.label}`.toLowerCase().includes(term))) }));
  const items = results.flatMap(group => group.items);
  const indexes = new Map(items.map((item, index) => [item.value, index]));
  const itemId = (index: number) => `${id}-item-${index}`;
  const Icon = kind === 'Repository' ? IconFolder : IconGitBranch;

  function move(next: number) {
    if (!items.length) return;
    const index = Math.max(0, Math.min(next, items.length - 1));
    setCursor(index);
    list.current?.querySelector(`[data-index="${index}"]`)?.scrollIntoView({ block: 'nearest' });
  }
  return <section className="worktree-picker" data-element={`${kind} picker`}>
    <TextInput autoFocus role="combobox" aria-label={`Search ${kind === 'Repository' ? 'repositories' : 'branches'}`} aria-controls={id} aria-expanded="true" aria-autocomplete="list" aria-activedescendant={items[cursor] ? itemId(cursor) : undefined}
      leftSection={<IconSearch size={16}/>} placeholder={kind === 'Repository' ? 'Search repositories…' : 'Search branches…'} value={query}
      onChange={event => { setQuery(event.currentTarget.value); setCursor(0); if (list.current) list.current.scrollTop = 0; }}
      onKeyDown={event => {
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); move(cursor + (event.key === 'ArrowDown' ? 1 : -1)); }
        if (event.key === 'Enter' && items[cursor]) { event.preventDefault(); onSelect(items[cursor].value); }
      }}/>
    <div className="picker-results" ref={list} id={id} role="listbox" aria-label={`${kind} results`}>
      {results.filter(group => group.items.length).map(group => <div key={group.label} role="group" aria-label={group.label}>
        <div className="picker-heading" aria-hidden="true">{group.label}</div>
        {group.items.map(item => {
          const index = indexes.get(item.value)!;
          return <div key={item.value} id={itemId(index)} role="option" aria-selected={item.value === current} data-index={index} data-active={index === cursor}
            className="picker-row" onMouseDown={event => event.preventDefault()} onClick={() => onSelect(item.value)}>
            <Icon size={16}/><span className={kind === 'Base branch' ? 'ref-name' : undefined}>{item.value}</span>
            {item.detail && <small>{item.detail}</small>}{item.value === current && <IconCheck size={16}/>}
          </div>;
        })}
      </div>)}
      {!items.length && <div className="picker-empty" role="status">No matches</div>}
    </div>
  </section>;
}
