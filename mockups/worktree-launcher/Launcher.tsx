import { useState } from 'react';
import { Button, Modal, TextInput } from '@mantine/core';
import { IconArrowLeft, IconArrowRight, IconChevronRight, IconFolder, IconGitBranch, IconGitFork, IconPlus, IconSearch, IconTicket } from '@tabler/icons-react';
import { Picker, type PickerGroup } from './Picker';
import { recentRepos, refsFor, repos } from './picker-data';

const repoGroups: PickerGroup[] = [
  { label: 'Recent', items: repos.filter(repo => recentRepos.includes(repo.name)).map(repo => ({ value: repo.name, detail: repo.group })) },
  ...[...new Set(repos.map(repo => repo.group))].map(group => ({ label: group, items: repos.filter(repo => repo.group === group && !recentRepos.includes(repo.name)).map(repo => ({ value: repo.name })) })),
];
export const ticket = { id: 'PIC-42', title: 'Keep session drafts when switching worktrees', branch: 'pic-42-keep-session-drafts' };
export type Checkout = { repo: string; branch: string; base: string; linked: boolean };
export const linkedCheckout: Checkout = { repo: 'pi-chat', branch: ticket.branch, base: 'main', linked: true };

export function Launcher({ fromTask, fromSwitcher, onClose, onCreate }: { fromTask: boolean; fromSwitcher: boolean; onClose(): void; onCreate(value: Checkout): void }) {
  const [repoName, setRepo] = useState(repos[0].name);
  const repo = repos.find(item => item.name === repoName) ?? repos[0];
  const [branch, setBranch] = useState(fromTask ? ticket.branch : '');
  const [base, setBase] = useState(repo.base);
  const [picker, setPicker] = useState<'Repository' | 'Base branch' | null>(null);
  const name = branch.trim();
  const refs = refsFor(repo);
  const invalid = /\s|\.\.|[~^:?*\[\\]|^[/.-]|[/.]$/.test(name);
  const error = !name ? undefined : invalid ? 'Use a valid Git branch name.' : refs.local.includes(name) ? 'This branch already exists. Choose another name.' : undefined;
  const refGroups: PickerGroup[] = [
    { label: 'Default', items: [{ value: repo.base }] },
    { label: 'Local branches', items: refs.local.filter(ref => ref !== repo.base).map(value => ({ value })) },
    { label: 'Remote branches', items: refs.remote.map(value => ({ value })) },
  ];
  function select(value: string) {
    if (picker === 'Repository') {
      const next = repos.find(item => item.name === value);
      if (next && next.name !== repo.name) { setRepo(next.name); setBase(next.base); }
    } else setBase(value);
    setPicker(null);
  }
  return <Modal opened withCloseButton={!picker && !fromSwitcher} onClose={picker ? () => setPicker(null) : onClose} title={<span className="modal-title">
    {picker ? <><button type="button" className="picker-back" onClick={() => setPicker(null)} aria-label="Back to new worktree"><IconArrowLeft size={18}/></button>{picker === 'Repository' ? 'Choose repository' : 'Choose base branch'}</> : <>{fromSwitcher ? <button type="button" className="picker-back" onClick={onClose} aria-label="Back to Quick Switcher"><IconArrowLeft size={18}/></button> : <IconGitFork size={19}/>}New worktree</>}
  </span>} size={fromSwitcher ? 500 : 460} classNames={{ content: 'dialog', header: 'dialog-header' }}>
    {picker ? <Picker key={picker} kind={picker} groups={picker === 'Repository' ? repoGroups : refGroups} current={picker === 'Repository' ? repo.name : base} onSelect={select}/> : <form className="launcher" data-element="Shared worktree launcher" onSubmit={event => {
      event.preventDefault();
      if (name && !error) onCreate({ repo: repo.name, branch: name, base, linked: fromTask });
    }}>
      {fromTask && <div className="task-context"><IconTicket size={17}/><div><span className="ticket-id">{ticket.id}</span><strong>{ticket.title}</strong></div></div>}
      {fromTask ? <div className="fixed-repo"><span>Repository</span><strong><IconFolder size={16}/> {repo.name}</strong></div> : <div className="repo-field"><span>Repository</span><button type="button" className="repo-control" aria-label={`Choose repository, current ${repo.name}`} onClick={() => setPicker('Repository')}><IconFolder size={16}/><strong>{repo.name}</strong><IconChevronRight size={15}/></button></div>}
      <TextInput autoFocus data-autofocus label="Branch name" leftSection={<IconGitBranch size={16}/>} placeholder="e.g. feat/session-drafts" value={branch} onChange={event => setBranch(event.currentTarget.value)} error={error}/>
      <button type="button" className="base-control" onClick={() => setPicker('Base branch')}><span>Base branch</span><code>{base}</code><IconChevronRight size={14}/></button>
      <div className="dialog-actions"><Button variant="subtle" onClick={onClose}>Cancel</Button><Button variant="white" type="submit" disabled={!name || !!error} rightSection={<IconArrowRight size={16}/>}>Create & open</Button></div>
    </form>}
  </Modal>;
}

export function Switcher({ query, onQuery, onClose, onLaunch, onHome }: { query: string; onQuery(value: string): void; onClose(): void; onLaunch(): void; onHome(): void }) {
  const actionScope = query.startsWith('/');
  const search = actionScope ? query.slice(1).trimStart() : query;
  const terms = search.toLowerCase().trim().split(/\s+/);
  const create = terms.every(term => 'new worktree create branch git'.includes(term));
  const recent = !actionScope && terms.every(term => 'pi-chat main home'.includes(term));
  return <Modal opened onClose={onClose} title="Quick Switcher" size={500} classNames={{ content: 'dialog', header: 'dialog-header' }}>
    <form onSubmit={event => { event.preventDefault(); if (create) onLaunch(); else if (recent) onHome(); }} data-element="Quick Switcher">
      <TextInput data-autofocus aria-label="Search Quick Switcher" placeholder="Search or run an action…" leftSection={<IconSearch size={16}/>} value={query} onChange={event => onQuery(event.currentTarget.value)}/>
      <div className="switch-scopes" role="group" aria-label="Search scopes">
        <button type="button" aria-pressed={!actionScope} onClick={() => onQuery(search)}>All</button>
        <button type="button" aria-pressed={actionScope} onClick={() => onQuery(`/${search}`)}>/ Actions</button>
      </div>
      {create && <div className="switch-group"><div className="section-label">Actions</div><button type="submit" className="switch-row" data-element="Quick Open New worktree action"><IconPlus size={18}/><span>New worktree</span><kbd>↵</kbd></button></div>}
      {recent && <div className="switch-group"><div className="section-label">Recent</div><button type="button" className="switch-row recent" onClick={onHome}><IconFolder size={18}/><span>pi-chat</span><code>main</code></button></div>}
      {!create && !recent && <p className="no-match">No matching actions or workspaces.</p>}
    </form>
  </Modal>;
}
