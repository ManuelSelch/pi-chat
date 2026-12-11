import { useState } from 'react';
import { ActionIcon, Badge, Button, Loader, Modal, Select, TextInput, UnstyledButton } from '@mantine/core';
import { IconArrowLeft, IconArrowUp, IconCheck, IconChevronDown, IconChevronRight, IconCircle, IconCircleDashed, IconCircleHalf2, IconClipboardList, IconFolder, IconGitBranch, IconLayoutSidebar, IconLink, IconMaximize, IconMessage, IconRefresh, IconSearch, IconSettings, IconUnlink, IconX } from '@tabler/icons-react';
import { projectTasks, sessions, statuses, type Status, type Task } from './data';

function StatusIcon({ status }: { status: Status }) {
  const Icon = status === 'In progress' ? IconCircleHalf2 : status === 'In review' ? IconCheck : status === 'Backlog' ? IconCircleDashed : IconCircle;
  return <Icon size={15} className={`status status-${status.replaceAll(' ', '-').toLowerCase()}`}/>;
}
function TaskDetails({ task, linked, onBack, onLink }: { task: Task; linked: boolean; onBack(): void; onLink(): void }) {
  const [tab, setTab] = useState('details');
  return <section className="task-details" data-element="Task details">
    <div className="detail-navigation"><ActionIcon aria-label="Back to task list" variant="subtle" color="gray" onClick={onBack}><IconArrowLeft size={17}/></ActionIcon><span>{task.id}</span><div className="spacer"/>{linked && <Badge variant="light" color="blue" size="xs">This session</Badge>}</div>
    <h1>{task.title}</h1><div className="task-properties"><span><StatusIcon status={task.status}/>{task.status}</span><span className="assignee"><i>{task.assignee === 'Manuel' ? 'M' : '–'}</i>{task.assignee}</span></div>
    <Button fullWidth size="xs" variant={linked ? 'default' : 'light'} leftSection={linked ? <IconUnlink size={14}/> : <IconLink size={14}/>} onClick={onLink}>{linked ? 'Unlink from this session' : 'Work on this task'}</Button>
    <div className="detail-tabs"><UnstyledButton aria-pressed={tab === 'details'} className={tab === 'details' ? 'active' : ''} onClick={() => setTab('details')}>Details</UnstyledButton><UnstyledButton aria-pressed={tab === 'comments'} className={tab === 'comments' ? 'active' : ''} onClick={() => setTab('comments')}>Comments <span>{task.comments.length}</span></UnstyledButton></div>
    {tab === 'details' ? <div className="detail-copy"><p>{task.description}</p><h2>Acceptance criteria</h2><ul>{task.criteria.map(item => <li key={item}><IconCheck size={14}/><span>{item}</span></li>)}</ul></div> : <div className="comments">{task.comments.length ? task.comments.map((comment, index) => <article key={index}><strong>{comment.author}</strong><p>{comment.text}</p></article>) : <p className="muted">No comments</p>}</div>}
  </section>;
}
function TaskList({ tasks, linked, onSelect }: { tasks: Task[]; linked: string | null; onSelect(task: Task): void }) {
  const [query, setQuery] = useState('');
  const [collapsed, setCollapsed] = useState<Status[]>(['Backlog']);
  const filtered = tasks.filter(task => `${task.title} ${task.id}`.toLowerCase().includes(query.toLowerCase()));
  return <><div className="task-search"><TextInput aria-label="Search tasks" placeholder="Search tasks…" size="xs" leftSection={<IconSearch size={14}/>} value={query} onChange={event => setQuery(event.currentTarget.value)}/></div><div className="task-groups">{statuses.map(status => {
    const group = filtered.filter(task => task.status === status);
    const closed = collapsed.includes(status);
    return <section key={status} className="task-group"><UnstyledButton className="group-heading" aria-expanded={!closed} onClick={() => setCollapsed(closed ? collapsed.filter(item => item !== status) : [...collapsed, status])}>{closed ? <IconChevronRight size={12}/> : <IconChevronDown size={12}/>}<StatusIcon status={status}/><span>{status}</span><span className="count">{group.length}</span></UnstyledButton>{!closed && group.map(task => <UnstyledButton key={task.id} className={`task-row ${linked === task.id ? 'linked' : ''}`} onClick={() => onSelect(task)} data-element={`Task ${task.id}`}><div className="task-row-meta"><span>{task.id}</span>{linked === task.id && <span className="session-link"><IconLink size={11}/>This session</span>}</div><div className="task-row-title">{task.title}</div></UnstyledButton>)}{!closed && !group.length && <div className="group-empty">No tasks</div>}</section>;
  })}{query && !filtered.length && <p className="no-results">No matching tasks</p>}</div></>;
}
export function KaneoMockup() {
  const initialState = new URLSearchParams(location.search).get('state') ?? 'populated';
  const [sessionId, setSessionId] = useState('kaneo');
  const session = sessions.find(item => item.id === sessionId)!;
  const [bindings, setBindings] = useState<Record<string, string | null>>({ 'pi-chat': initialState === 'unmapped' ? null : 'pi-chat', 'studio-pilot': 'studio-pilot' });
  const [links, setLinks] = useState<Record<string, string | null>>(Object.fromEntries(sessions.map(item => [item.id, item.task])));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mappingOpen, setMappingOpen] = useState(false);
  const [mappingDraft, setMappingDraft] = useState<string | null>('pi-chat');
  const [viewState, setViewState] = useState(initialState);
  const [sidebar, setSidebar] = useState(true);
  const [expanded, setExpanded] = useState(false);
  const [panelOpen, setPanelOpen] = useState(true);
  const [refreshed, setRefreshed] = useState(false);
  const project = bindings[session.repo];
  const tasks = viewState === 'empty' ? [] : project ? projectTasks[project] ?? [] : [];
  const linkedId = links[session.id];
  const linked = tasks.find(task => task.id === linkedId);
  const selected = tasks.find(task => task.id === selectedId);
  const switchSession = (id: string) => { setSessionId(id); setSelectedId(null); setRefreshed(false); };
  const refresh = () => { setViewState('populated'); setRefreshed(true); };
  const openMapping = () => { setMappingDraft(project ?? session.repo); setMappingOpen(true); };
  return <div className="kaneo-workspace">
    <header className="app-header"><ActionIcon aria-label="Toggle sessions" variant="subtle" color="gray" onClick={() => setSidebar(!sidebar)}><IconLayoutSidebar size={18}/></ActionIcon><span className="repository">{session.repo}</span><IconChevronRight size={12} className="muted"/><span className="branch"><IconGitBranch size={14}/>{session.branch}</span><div className="spacer"/>{linked && <UnstyledButton className="header-task" onClick={() => { setPanelOpen(true); setSelectedId(linked.id); }}><StatusIcon status={linked.status}/>{linked.id}<span>{linked.title}</span></UnstyledButton>}<ActionIcon aria-label="Open Kaneo tasks" variant={panelOpen ? 'light' : 'subtle'} color={panelOpen ? 'blue' : 'gray'} onClick={() => setPanelOpen(!panelOpen)}><IconClipboardList size={18}/></ActionIcon></header>
    <div className="workspace-body">{sidebar && <aside className="session-sidebar"><div className="sidebar-title">Sessions <Badge size="xs" color="gray" variant="outline">Mockup</Badge></div>{['pi-chat', 'studio-pilot'].map(repo => <section key={repo}><div className="repository-group"><IconFolder size={13}/>{repo}</div>{sessions.filter(item => item.repo === repo).map(item => <UnstyledButton key={item.id} className={`session-row ${sessionId === item.id ? 'active' : ''}`} onClick={() => switchSession(item.id)}><IconMessage size={14}/><div><span>{item.name}</span><small>{item.branch}</small></div>{item.id === 'kaneo' && <i className="idle-dot"/>}</UnstyledButton>)}</section>)}<div className="sidebar-footer"><span>Local workspace</span><span className="connection-dot"/></div></aside>}
      <main className={`main-content ${expanded && panelOpen ? 'panel-expanded' : ''}`}>
        <section className="conversation"><div className="transcript"><div className="message-author">You</div><div className="user-message">{session.repo === 'pi-chat' ? 'Let’s work on the next slice. Keep the task and acceptance criteria close to the conversation.' : 'Let’s review the material pickup flow.'}</div><div className="message-author assistant">Pi <span>Claude Sonnet 4.6</span></div><p>{linked ? <>This session is linked to <strong>{linked.id}</strong>. You can inspect its details in the task panel.</> : 'No task is linked to this session. Choose one from the project when you are ready.'}</p><div className="context-card"><IconGitBranch size={15}/><div><strong>{session.branch}</strong><code>{session.path}</code></div></div><p className="muted small">{session.id === 'main' ? 'Same repository, same Kaneo project. This session has its own task selection.' : 'Task browsing and linking are simulated in this mockup.'}</p></div><div className="composer"><div className="composer-placeholder">Message Pi…</div><div><span>Claude Sonnet 4.6</span><span className="spacer"/><IconArrowUp size={16}/></div></div></section>
        {panelOpen && <aside className="kaneo-panel" data-element="Kaneo task panel"><div className="panel-tabs"><span><IconClipboardList size={15}/>Tasks</span><div className="spacer"/><ActionIcon aria-label={expanded ? 'Restore split view' : 'Expand tasks'} variant="subtle" color="gray" size="sm" onClick={() => setExpanded(!expanded)}><IconMaximize size={15}/></ActionIcon><ActionIcon aria-label="Close tasks" variant="subtle" color="gray" size="sm" onClick={() => setPanelOpen(false)}><IconX size={15}/></ActionIcon></div><div className="project-header"><UnstyledButton className="project-selector" onClick={openMapping} aria-label="Configure repository project"><span className="project-mark">{project === 'studio-pilot' ? 'S' : 'P'}</span><div><strong>{project === 'pi-chat' ? 'Pi Chat' : project === 'studio-pilot' ? 'StudioPilot' : 'Choose project'}</strong><small>{session.repo}</small></div><IconChevronDown size={13}/></UnstyledButton><div className="spacer"/><ActionIcon aria-label="Refresh tasks" variant="subtle" color="gray" size="sm" onClick={refresh}>{refreshed ? <IconCheck size={15}/> : <IconRefresh size={15}/>}</ActionIcon><ActionIcon aria-label="Repository mapping settings" variant="subtle" color="gray" size="sm" onClick={openMapping}><IconSettings size={15}/></ActionIcon></div>
          {!project ? <div className="panel-state"><IconLink size={25}/><h2>Connect this repository</h2><p>Use one Kaneo project across all worktrees.</p><Button size="xs" variant="light" onClick={openMapping}>Choose project</Button></div> : viewState === 'loading' ? <div className="panel-state" role="status"><Loader size="sm"/><p>Loading tasks…</p><Button size="xs" variant="subtle" onClick={refresh}>Finish simulated load</Button></div> : viewState === 'error' ? <div className="panel-state" role="alert"><h2>Couldn’t load tasks</h2><p>Kaneo is unavailable. Your project mapping is unchanged.</p><Button size="xs" variant="light" onClick={refresh}>Retry</Button></div> : selected ? <TaskDetails key={selected.id} task={selected} linked={linkedId === selected.id} onBack={() => setSelectedId(null)} onLink={() => setLinks({ ...links, [session.id]: linkedId === selected.id ? null : selected.id })}/> : <TaskList tasks={tasks} linked={linkedId ?? null} onSelect={task => setSelectedId(task.id)}/>}
          <div className="panel-footer"><IconLink size={12}/><span>Repository mapping</span><span className="spacer"/><span>{refreshed ? 'Just refreshed' : 'All worktrees'}</span></div></aside>}
      </main>
    </div>
    <Modal opened={mappingOpen} onClose={() => setMappingOpen(false)} title="Repository project" centered size="sm"><div className="mapping-form"><div className="mapping-repo"><IconFolder size={16}/><strong>{session.repo}</strong></div><Select label="Workspace" data={['Personal']} value="Personal" allowDeselect={false} readOnly/><Select label="Kaneo project" data={[{ value: 'pi-chat', label: 'Pi Chat' }, { value: 'studio-pilot', label: 'StudioPilot' }]} value={mappingDraft} onChange={setMappingDraft} allowDeselect={false}/><p>Applies to every session and worktree in this repository.</p><div className="mapping-actions"><Button size="xs" color="gray" variant="subtle" onClick={() => setMappingOpen(false)}>Cancel</Button><Button size="xs" disabled={!mappingDraft} onClick={() => { setBindings({ ...bindings, [session.repo]: mappingDraft }); setLinks(Object.fromEntries(Object.entries(links).map(([id, value]) => [id, sessions.find(item => item.id === id)?.repo === session.repo && mappingDraft !== project ? null : value]))); setSelectedId(null); setViewState('populated'); setMappingOpen(false); }}>Save mapping</Button></div></div></Modal>
  </div>;
}
