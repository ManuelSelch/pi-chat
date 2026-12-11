import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ActionIcon, Modal, TextInput, UnstyledButton } from '@mantine/core';
import { IconArrowLeft, IconBolt, IconFolder, IconGitBranch, IconMessagePlus, IconX } from '@tabler/icons-react';

type Item = { id: string; label: string; context: string; kind: 'action' | 'worktree' | 'session' | 'project'; disabled?: boolean; keywords?: string };
const scopes = [{ prefix: '', label: 'All' }, { prefix: '#', label: '# Folders' }, { prefix: '%', label: '% Worktrees' }, { prefix: '@', label: '@ Sessions' }, { prefix: '/', label: '/ Actions' }];
const kinds = { '#': 'project', '%': 'worktree', '@': 'session', '/': 'action' } as const;
const icons = { action: IconBolt, worktree: IconGitBranch, session: IconMessagePlus, project: IconFolder };

export function WorktreeSwitcher({ opened, query, onQuery, onClose, branch, disabledPush, pushDetail, primary, merged, page, onBack, children, onChoose }: {
  opened: boolean; query: string; onQuery(value: string): void; onClose(): void; branch: string; disabledPush: boolean; pushDetail: string; primary: boolean; merged: boolean;
  page: string | null; onBack(): void; children: ReactNode; onChoose(id: string): void;
}) {
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const scope = scopes.find(item => item.prefix && query.startsWith(item.prefix)) ?? scopes[0]!;
  const terms = query.slice(scope.prefix.length).trim().toLowerCase().split(/\s+/).filter(Boolean);
  const context = `pi-chat ${branch}`;
  const items: Item[] = [
    { id: 'session', label: 'Improve quick open', context, kind: 'session' },
    { id: 'project', label: 'pi-chat', context: '~/projects/pi-chat', kind: 'project' },
    { id: 'checkout', label: branch, context: 'pi-chat', kind: 'worktree' },
    { id: 'create', label: 'New worktree…', context, kind: 'action' },
    { id: 'move', label: 'Move session to worktree…', context, kind: 'action' },
    { id: 'push', label: 'Push branch', context: `${context} ${pushDetail}`, kind: 'action', keywords: 'worktree git remote upload', disabled: disabledPush },
    { id: 'merge', label: 'Merge worktree…', context, kind: 'action', disabled: primary || merged },
    { id: 'remove', label: 'Remove worktree…', context, kind: 'action', disabled: primary },
    { id: 'here', label: 'New session', context, kind: 'action' },
    { id: 'main', label: 'New session in main', context: 'pi-chat main', kind: 'action' },
  ];
  const results = items.filter(item => (!scope.prefix || item.kind === kinds[scope.prefix as keyof typeof kinds]) && terms.every(term => `${item.label} ${item.context} ${item.keywords ?? ''}`.toLowerCase().includes(term)));
  const index = results[active] && !results[active]!.disabled ? active : results.findIndex(item => !item.disabled);
  const updateQuery = (value: string) => { setActive(0); onQuery(value); };
  useEffect(() => { if (opened && !page) input.current?.focus(); }, [opened, page]);
  useEffect(() => { document.getElementById(`worktree-result-${index}`)?.scrollIntoView({ block: 'nearest' }); }, [index]);
  return <Modal opened={opened} onClose={onClose} title={page ?? 'Quick switcher'} withCloseButton={false} size="lg" padding={0} styles={{ header: { display: 'none' } }} overlayProps={{ backgroundOpacity: .3 }} classNames={{ content: 'switcher-modal' }}>
    {page ? <><div className="switcher-page-heading"><ActionIcon aria-label="Back to quick switcher" variant="subtle" color="gray" onClick={onBack}><IconArrowLeft size={17}/></ActionIcon><span>{page}</span><ActionIcon aria-label="Close quick switcher" variant="subtle" color="gray" onClick={onClose}><IconX size={17}/></ActionIcon></div><div className="switcher-page-context context-parts"><span>pi-chat</span><IconGitBranch size={12}/><span className="context-branch">{branch}</span></div><div className="switcher-form">{children}</div></> : <div className="switcher-search" data-element="Worktree actions in quickswitcher">
      <TextInput ref={input} data-autofocus aria-label="Search folders, worktrees, sessions and actions" placeholder="Search folders, worktrees, sessions and actions…" variant="unstyled" size="md" value={query} onChange={event => updateQuery(event.currentTarget.value)} onKeyDown={event => {
        if (event.nativeEvent.isComposing) return;
        if (event.key === 'Tab') {
          event.preventDefault(); const next = scopes[(scopes.indexOf(scope) + (event.shiftKey ? -1 : 1) + scopes.length) % scopes.length]!;
          updateQuery(next.prefix + query.slice(scope.prefix.length)); return;
        }
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault(); const step = event.key === 'ArrowDown' ? 1 : -1;
          for (let offset = 1; offset <= results.length; offset++) { const next = (index + step * offset + results.length * 2) % results.length; if (!results[next]?.disabled) { setActive(next); break; } } return;
        }
        if (event.key === 'Enter' && results[index] && !results[index]!.disabled) { event.preventDefault(); onChoose(results[index]!.id); }
      }} aria-controls="worktree-switcher-results" aria-activedescendant={index >= 0 ? `worktree-result-${index}` : undefined}/>
      <div className="switcher-scopes" aria-label="Search scopes">{scopes.map(item => <UnstyledButton key={item.label} aria-pressed={scope.prefix === item.prefix} onClick={() => { updateQuery(item.prefix); input.current?.focus(); }}>{item.label}</UnstyledButton>)}</div>
      <div className="switcher-results" role="listbox" id="worktree-switcher-results" aria-label="Folders, worktrees, sessions and actions">
        {!results.length && <div className="switcher-empty">Nothing matches “{query}”.</div>}
        {results.map((item, position) => { const Icon = icons[item.kind]; return <UnstyledButton key={item.id} id={`worktree-result-${position}`} role="option" aria-selected={position === index} disabled={item.disabled} className="switcher-result" onClick={() => onChoose(item.id)}><Icon size={16}/><span><span className="result-name">{item.label}</span><small className="context-parts">{item.kind === 'action' || item.kind === 'session' ? <><span>pi-chat</span><IconGitBranch size={12}/><span className="context-branch">{item.id === 'main' ? 'main' : branch}</span></> : item.context}</small></span>{item.id === 'push' && <span className="result-detail">{pushDetail}</span>}</UnstyledButton>; })}
      </div>
      <div className="switcher-help">Tab to cycle filters&nbsp; ↑↓ to move&nbsp; Enter to open&nbsp; Esc to close</div>
    </div>}
  </Modal>;
}
