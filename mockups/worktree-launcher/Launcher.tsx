import { useState } from 'react';
import { Button, Modal, Select, TextInput } from '@mantine/core';
import { IconArrowRight, IconChevronRight, IconFolder, IconGitBranch, IconGitFork, IconSearch, IconTicket } from '@tabler/icons-react';

export const repos = [
  { name: 'pi-chat', base: 'main', branches: ['main', 'develop', 'release'] },
  { name: 'pi-server', base: 'main', branches: ['main', 'develop'] },
  { name: 'docs-site', base: 'trunk', branches: ['trunk', 'next'] },
];
export const ticket = { id: 'PIC-42', title: 'Keep session drafts when switching worktrees', branch: 'pic-42-keep-session-drafts' };
export type Checkout = { repo: string; branch: string; base: string; linked: boolean };
export const linkedCheckout: Checkout = { repo: 'pi-chat', branch: ticket.branch, base: 'main', linked: true };

export function Launcher({ fromTask, onClose, onCreate }: { fromTask: boolean; onClose(): void; onCreate(value: Checkout): void }) {
  const [repoName, setRepo] = useState(repos[0].name);
  const repo = repos.find(item => item.name === repoName) ?? repos[0];
  const [branch, setBranch] = useState(fromTask ? ticket.branch : '');
  const [base, setBase] = useState(repo.base);
  const [editBase, setEditBase] = useState(false);
  const name = branch.trim();
  const invalid = /\s|\.\.|[~^:?*\[\\]|^[/.-]|[/.]$/.test(name);
  const error = !name ? undefined : invalid ? 'Use a valid Git branch name.' : repo.branches.includes(name) || name === 'feat/quick-switcher' ? 'This branch already exists. Choose another name.' : undefined;
  return <Modal opened onClose={onClose} title={<span className="modal-title"><IconGitFork size={19}/>New worktree</span>} size={460} classNames={{ content: 'dialog', header: 'dialog-header' }}>
    <form className="launcher" data-element="Shared worktree launcher" onSubmit={event => {
      event.preventDefault();
      if (name && !error) onCreate({ repo: repo.name, branch: name, base, linked: fromTask });
    }}>
      {fromTask && <div className="task-context"><IconTicket size={17}/><div><span className="ticket-id">{ticket.id}</span><strong>{ticket.title}</strong></div></div>}
      {fromTask ? <div className="fixed-repo"><span>Repository</span><strong><IconFolder size={16}/> {repo.name}</strong></div> : <Select label="Repository" aria-label="Repository" leftSection={<IconFolder size={16}/>} value={repo.name} data={repos.map(item => item.name)} searchable allowDeselect={false} onChange={value => {
        const next = repos.find(item => item.name === value);
        if (!next) return;
        setRepo(next.name); setBase(next.base); setEditBase(false);
      }}/>}
      <TextInput data-autofocus label="Branch name" leftSection={<IconGitBranch size={16}/>} placeholder="e.g. feat/session-drafts" value={branch} onChange={event => setBranch(event.currentTarget.value)} error={error}/>
      {editBase ? <Select label="Base branch" value={base} data={repo.branches} allowDeselect={false} onChange={value => { if (value) { setBase(value); setEditBase(false); } }}/>
        : <button type="button" className="base-control" onClick={() => setEditBase(true)}><span>Base branch</span><code>{base}</code><IconChevronRight size={14}/></button>}
      <div className="dialog-actions"><Button variant="subtle" onClick={onClose}>Cancel</Button><Button variant="white" type="submit" disabled={!name || !!error} rightSection={<IconArrowRight size={16}/>}>Create & open</Button></div>
    </form>
  </Modal>;
}

export function Switcher({ onClose, onLaunch, onHome }: { onClose(): void; onLaunch(): void; onHome(): void }) {
  const [query, setQuery] = useState('');
  const terms = query.toLowerCase().trim().split(/\s+/);
  const create = terms.every(term => 'new worktree create branch git'.includes(term));
  const recent = terms.every(term => 'pi-chat main home'.includes(term));
  return <Modal opened onClose={onClose} title="Quick Switcher" size={500} classNames={{ content: 'dialog', header: 'dialog-header' }}>
    <form onSubmit={event => { event.preventDefault(); if (create) onLaunch(); else if (recent) onHome(); }} data-element="Quick Switcher">
      <TextInput data-autofocus aria-label="Search Quick Switcher" placeholder="Search or run an action…" leftSection={<IconSearch size={16}/>} value={query} onChange={event => setQuery(event.currentTarget.value)}/>
      {create && <div className="switch-group"><div className="section-label">Actions</div><button type="submit" className="switch-row"><IconGitFork size={18}/><span>New worktree</span><kbd>↵</kbd></button></div>}
      {recent && <div className="switch-group"><div className="section-label">Recent</div><button type="button" className="switch-row recent" onClick={onHome}><IconFolder size={18}/><span>pi-chat</span><code>main</code></button></div>}
      {!create && !recent && <p className="no-match">No matching actions or workspaces.</p>}
    </form>
  </Modal>;
}
