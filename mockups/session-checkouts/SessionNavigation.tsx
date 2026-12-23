import { useState } from 'react';
import { ActionIcon, Button, Modal, SegmentedControl, TextInput, UnstyledButton } from '@mantine/core';
import { IconArchive, IconChevronRight, IconClock, IconFolder, IconGitBranch, IconMessage, IconPlus, IconSearch, IconX } from '@tabler/icons-react';
import { projects, projectById, type ProjectId, type Session } from './model';

export function SessionRow({ session, selected, showProject, onOpen }: { session: Session; selected?: boolean; showProject?: boolean; onOpen(): void }) {
  const project = projectById(session.project);
  return <UnstyledButton className="session-row" data-element="Session row" aria-current={selected || undefined} onClick={onOpen}>
    <IconMessage size={15} stroke={1.6} className="row-icon" />
    <span className="row-copy">
      <strong>{session.title}</strong>
      <small><IconGitBranch size={12}/>{showProject ? project.name + ' / ' : ''}{session.checkout}{session.missing ? ' (unavailable)' : ''}</small>
    </span>
    {session.status === 'running' && <span className="status-dot" role="img" aria-label="Running" />}
  </UnstyledButton>;
}

type Shelf = 'later' | 'archived';
export function SessionNavigation({ sessions, selected, onOpen, onNew, onSearch, close }: {
  sessions: Session[]; selected?: string; onOpen(id: string): void; onNew(): void; onSearch(): void; close(): void;
}) {
  const [collapsed, setCollapsed] = useState<ProjectId[]>([]);
  const [shelf, setShelf] = useState<Shelf>();
  return <nav className="navigation" aria-label="Sessions">
    <div className="nav-actions">
      <Button fullWidth variant="default" size="compact-sm" leftSection={<IconPlus size={16}/>} onClick={onNew} data-element="New session">New session</Button>
      <ActionIcon size={34} variant="default" aria-label="Find sessions" onClick={onSearch}><IconSearch size={16}/></ActionIcon>
      <ActionIcon className="mobile-only" size={34} variant="subtle" aria-label="Close sessions" onClick={close}><IconX size={17}/></ActionIcon>
    </div>
    <div className="nav-scroll">
      <div className="nav-label">Projects</div>
      {projects.map(project => {
        const open = !collapsed.includes(project.id);
        const rows = sessions.filter(item => item.project === project.id && item.status !== 'later' && item.status !== 'archived');
        return <section key={project.id} className="nav-group">
          <UnstyledButton className="nav-project" aria-expanded={open} onClick={() => setCollapsed(previous => open ? [...previous, project.id] : previous.filter(id => id !== project.id))}>
            <IconChevronRight size={13} className={open ? 'expanded' : ''}/><IconFolder size={15}/><span>{project.name}</span>
          </UnstyledButton>
          {open && rows.map(session => <SessionRow key={session.id} session={session} selected={selected === session.id} onOpen={() => onOpen(session.id)}/>)}
        </section>;
      })}
    </div>
    <div className="nav-shelves">
      {(['later', 'archived'] as const).map(key => {
        const rows = sessions.filter(item => item.status === key);
        return <section key={key}>
          <UnstyledButton className="shelf-toggle" aria-expanded={shelf === key} onClick={() => setShelf(shelf === key ? undefined : key)}>
            {key === 'later' ? <IconClock size={15}/> : <IconArchive size={15}/>}
            <span>{key === 'later' ? 'Later' : 'Archive'}</span><small>{rows.length}</small>
          </UnstyledButton>
          {shelf === key && rows.map(session => <SessionRow key={session.id} session={session} showProject onOpen={() => onOpen(session.id)}/>)}
        </section>;
      })}
    </div>
  </nav>;
}

export function SessionSearch({ sessions, project, close, onOpen }: { sessions: Session[]; project: ProjectId; close(): void; onOpen(id: string): void }) {
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState('project');
  const results = sessions.filter(item => item.status !== 'archived' && (scope === 'all' || item.project === project) &&
    `${item.title} ${item.checkout} ${projectById(item.project).name}`.toLowerCase().includes(query.trim().toLowerCase()));
  return <Modal opened onClose={close} title="Find sessions" size="md">
    <form onSubmit={event => { event.preventDefault(); if (results[0]) onOpen(results[0].id); }}>
      <TextInput autoFocus value={query} onChange={event => setQuery(event.currentTarget.value)} placeholder="Title or branch" aria-label="Search by title or branch" leftSection={<IconSearch size={16}/>} />
      <SegmentedControl fullWidth mt="sm" size="xs" value={scope} onChange={setScope} data={[{ value: 'project', label: projectById(project).name }, { value: 'all', label: 'All projects' }]} />
    </form>
    <div className="search-results">{results.length ? results.map(session => <SessionRow key={session.id} session={session} showProject={scope === 'all'} onOpen={() => onOpen(session.id)}/>) : <p className="muted-copy">No matching sessions</p>}</div>
  </Modal>;
}
