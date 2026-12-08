import { useState } from 'react';
import { ActionIcon, Badge, Button, Checkbox, Menu, Modal, SegmentedControl, Select, TextInput, UnstyledButton } from '@mantine/core';
import { IconArrowUp, IconArrowUpRight, IconCheck, IconChevronDown, IconChevronRight, IconCode, IconFolder, IconGitBranch, IconLayoutSidebar, IconMessage, IconPlus, IconX } from '@tabler/icons-react';

type Session = { id: string; name: string; running?: boolean };
type Feature = { id: string; name: string; branch: string; files: number; sessions: Session[] };
type Concept = 'minimal' | 'sidebar' | 'overview';
const initialFeatures: Feature[] = [
  { id: 'worktrees', name: 'Worktree experience', branch: 'feat/worktree-ui', files: 8, sessions: [{ id: 'design', name: 'Explore the UI' }, { id: 'implementation', name: 'Implement workspace creation', running: true }, { id: 'review', name: 'Review safety checks' }] },
  { id: 'search', name: 'Search conversations', branch: 'feat/session-search', files: 3, sessions: [{ id: 'search-impl', name: 'Implement search' }] },
  { id: 'preview', name: 'Preview controls', branch: 'feat/preview-controls', files: 0, sessions: [{ id: 'preview-review', name: 'Review header changes' }] },
];
const concepts = [{ value: 'minimal', label: '01  Switcher' }, { value: 'sidebar', label: '02  Feature sidebar' }, { value: 'overview', label: '03  Feature overview' }];

function SessionRow({ session, selected, onSelect }: { session: Session; selected: boolean; onSelect(): void }) {
  return <UnstyledButton className={`session-row ${selected ? 'selected' : ''}`} onClick={onSelect}><IconMessage size={14}/><span>{session.name}</span>{session.running && <i className="status-dot"/>}</UnstyledButton>;
}
function NewFeatureDialog({ opened, onClose, onCreate }: { opened: boolean; onClose(): void; onCreate(name: string, branch: string): void }) {
  const [name, setName] = useState('Keyboard navigation');
  const [branch, setBranch] = useState('feat/keyboard-navigation');
  const [base, setBase] = useState<string | null>('main');
  const [setup, setSetup] = useState(true);
  return <Modal opened={opened} onClose={onClose} title="New feature" centered size="sm">
    <form className="feature-form" onSubmit={event => { event.preventDefault(); if (name.trim() && branch.trim()) onCreate(name.trim(), branch.trim()); }}>
      <TextInput autoFocus label="Feature" value={name} onChange={event => { const next = event.currentTarget.value; setName(next); setBranch(`feat/${next.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`); }} required/>
      <TextInput label="Branch" value={branch} onChange={event => setBranch(event.currentTarget.value)} required/>
      <Select label="Base branch" value={base} onChange={setBase} data={['main', 'develop', 'feat/worktree-ui']} allowDeselect={false}/>
      <div className="path-preview"><IconFolder size={14}/><code>~/.worktrees/pi-chat/{branch.replaceAll('/', '-')}</code></div>
      <Checkbox label="Run project setup" checked={setup} onChange={event => setSetup(event.currentTarget.checked)} size="xs"/>
      <p className="subtle">A separate worktree. Sessions in this feature share its files.</p>
      <div className="dialog-actions"><Button variant="subtle" color="gray" onClick={onClose}>Cancel</Button><Button type="submit" color="gray">Create feature</Button></div>
    </form>
  </Modal>;
}
function WorkspaceSwitcher({ features, active, onSelect, onNew, onNewSession }: { features: Feature[]; active: Feature; onSelect(id: string): void; onNew(): void; onNewSession(): void }) {
  return <Menu width={310} position="bottom-start" shadow="md"><Menu.Target><UnstyledButton className="workspace-switcher"><IconGitBranch size={15}/><span>{active.branch}</span><IconChevronDown size={13}/></UnstyledButton></Menu.Target><Menu.Dropdown>
    <Menu.Label>pi-chat</Menu.Label>
    {features.map(feature => <Menu.Item key={feature.id} leftSection={<IconGitBranch size={15}/>} rightSection={feature.id === active.id ? <IconCheck size={14}/> : undefined} onClick={() => onSelect(feature.id)}><div>{feature.name}</div><small className="subtle">{feature.branch}</small></Menu.Item>)}
    <Menu.Divider/><Menu.Item leftSection={<IconPlus size={15}/>} onClick={onNew}>New feature</Menu.Item><Menu.Item leftSection={<IconMessage size={15}/>} onClick={onNewSession}>New session in this feature</Menu.Item>
  </Menu.Dropdown></Menu>;
}
function FeatureSidebar({ features, active, sessionId, concept, onSelect, onSession, onNew, onNewSession, onOverview }: { features: Feature[]; active: Feature; sessionId: string; concept: Concept; onSelect(id: string): void; onSession(id: string): void; onNew(): void; onNewSession(): void; onOverview(): void }) {
  return <aside className="sidebar">
    <div className="sidebar-heading"><span>pi-chat</span><ActionIcon aria-label="New feature" variant="subtle" color="gray" size="sm" onClick={onNew}><IconPlus size={17}/></ActionIcon></div>
    {concept === 'minimal' ? <>
      <div className="section-label">Now</div>
      {features.flatMap(feature => feature.sessions.map(session => <UnstyledButton className={`inbox-row ${session.id === sessionId ? 'selected' : ''}`} key={session.id} onClick={() => { onSelect(feature.id); onSession(session.id); }}><div><IconGitBranch size={13}/><span>{feature.branch}</span>{session.running && <i className="status-dot"/>}</div><small>{session.name}</small></UnstyledButton>))}
    </> : <>
      <div className="section-label">Features <span>{features.length}</span></div>
      {features.map(feature => <div className="feature-group" key={feature.id}>
        <UnstyledButton className={`feature-row ${active.id === feature.id ? 'active-feature' : ''}`} onClick={() => { onSelect(feature.id); if (concept === 'overview') onOverview(); }}>
          {active.id === feature.id ? <IconChevronDown size={13}/> : <IconChevronRight size={13}/>}<span>{feature.name}</span>{feature.sessions.some(s => s.running) && <i className="status-dot"/>}
        </UnstyledButton>
        {active.id === feature.id && <div className="feature-sessions"><div className="branch-label"><IconGitBranch size={12}/>{feature.branch}</div>{feature.sessions.map(session => <SessionRow key={session.id} session={session} selected={session.id === sessionId} onSelect={() => onSession(session.id)}/>)}<UnstyledButton className="new-session" onClick={onNewSession}><IconPlus size={13}/>New session</UnstyledButton></div>}
      </div>)}
    </>}
    <div className="sidebar-bottom"><IconFolder size={14}/><span>Main checkout</span><code>main</code></div>
  </aside>;
}
function FeatureOverview({ feature, onSession, onNewSession }: { feature: Feature; onSession(id: string): void; onNewSession(): void }) {
  return <div className="overview"><div className="eyebrow">pi-chat</div><h1>{feature.name}</h1><div className="overview-meta"><span><IconGitBranch size={14}/>{feature.branch}</span><span>{feature.files} changed files</span></div>
    <div className="overview-section-heading"><h2>Sessions</h2><ActionIcon variant="subtle" color="gray" aria-label="New session in this feature" onClick={onNewSession}><IconPlus size={17}/></ActionIcon></div>
    <div className="session-cards">{feature.sessions.map(session => <UnstyledButton className="session-card" key={session.id} onClick={() => onSession(session.id)}><IconMessage size={18}/><div><strong>{session.name}</strong><small>{session.running ? 'Working' : 'Ready'}</small></div>{session.running ? <i className="status-dot"/> : <IconArrowUpRight size={16}/>}</UnstyledButton>)}</div>
    <div className="shared-note"><IconFolder size={14}/><span>All sessions share this worktree and uncommitted changes.</span></div>
    <div className="overview-section-heading"><h2>Workspace</h2><Badge color="gray" variant="light">Mock data</Badge></div>
    <div className="workspace-facts"><div><span>Directory</span><code>~/.worktrees/pi-chat/{feature.branch.replaceAll('/', '-')}</code></div><div><span>Base</span><code>main</code></div><div><span>Setup</span><span className="setup-ready"><IconCheck size={14}/>Ready</span></div></div>
  </div>;
}
function Conversation({ feature, session, isNew, conflict, onSend }: { feature: Feature; session: Session; isNew: boolean; conflict: boolean; onSend(text: string): void }) {
  const [draft, setDraft] = useState('');
  const [sent, setSent] = useState('');
  const [allowed, setAllowed] = useState(false);
  return <div className="conversation"><div className="transcript">
    {isNew && !sent ? <div className="empty-session"><IconMessage size={26} stroke={1.3}/><h1>{session.name}</h1><p>{feature.name}</p></div> : <>
      <div className="message-role">You</div><div className="user-message">{sent || 'How should we make feature worktrees feel native in pi-chat?'}</div>
      <div className="message-role assistant-role">Pi <span>Claude Sonnet 4.6</span></div><div className="assistant-message">{sent ? 'Mockup only — no agent is running and no files have changed.' : <>A feature can be the shared workspace, while each session keeps its own conversation.<p>Creating a new session here would keep us on <code>{feature.branch}</code>. Starting another feature would create a separate worktree.</p></>}</div>
      {!sent && <div className="tool-summary"><IconCheck size={14}/><span>Read 4 files</span><span>Explored workspace navigation</span></div>}
    </>}
  </div><div className="composer-area">
    {conflict && !allowed && <div className="shared-warning"><div><i className="status-dot"/><span>“Implement workspace creation” is working in this worktree.</span></div><Button variant="subtle" color="yellow" size="compact-xs" onClick={() => setAllowed(true)}>Allow shared editing</Button></div>}
    <form className="composer" onSubmit={event => { event.preventDefault(); if (!draft.trim() || (conflict && !allowed)) return; setSent(draft); onSend(draft); setDraft(''); }}><textarea aria-label="Message Pi" placeholder={isNew ? 'Start a session in this feature…' : 'Message Pi…'} value={draft} onChange={event => setDraft(event.currentTarget.value)}/><div className="composer-controls"><span>Claude Sonnet 4.6</span><IconChevronDown size={12}/><span className="thinking">Thinking: medium</span><ActionIcon type="submit" color="gray" variant="light" aria-label="Send simulated message" disabled={!draft.trim() || (conflict && !allowed)}><IconArrowUp size={16}/></ActionIcon></div></form>
    <div className="composer-context"><span><IconGitBranch size={12}/>{feature.branch}</span><span>{feature.sessions.length} sessions share this worktree</span></div>
  </div></div>;
}
export function WorktreeMockup() {
  const params = new URLSearchParams(location.search);
  const initialConcept = params.get('concept');
  const [concept, setConcept] = useState<Concept>(initialConcept === 'minimal' || initialConcept === 'overview' ? initialConcept : 'sidebar');
  const [features, setFeatures] = useState(initialFeatures);
  const [activeId, setActiveId] = useState('worktrees');
  const [sessionId, setSessionId] = useState('design');
  const [newSessionIds, setNewSessionIds] = useState<string[]>([]);
  const [newFeatureOpen, setNewFeatureOpen] = useState(params.get('state') === 'create');
  const [overview, setOverview] = useState(true);
  const [sidebar, setSidebar] = useState(params.get('sidebar') !== '0');
  const [notice, setNotice] = useState('');
  const active = features.find(f => f.id === activeId)!;
  const session = active.sessions.find(s => s.id === sessionId) ?? active.sessions[0]!;
  const conflict = params.get('state') === 'shared' || newSessionIds.includes(session.id) && active.sessions.some(s => s.running && s.id !== session.id);
  const selectFeature = (id: string) => { setActiveId(id); setSessionId(features.find(f => f.id === id)!.sessions[0]!.id); setOverview(true); };
  const newSession = () => { const id = `session-${features.reduce((n, f) => n + f.sessions.length, 0)}`; setFeatures(features.map(f => f.id === active.id ? { ...f, sessions: [...f.sessions, { id, name: `Session ${f.sessions.length + 1}` }] } : f)); setSessionId(id); setNewSessionIds([...newSessionIds, id]); setOverview(false); };
  const selectSession = (id: string) => { setSessionId(id); setOverview(false); };
  const changeConcept = (value: string) => { setConcept(value as Concept); setOverview(true); const url = new URL(location.href); url.searchParams.set('concept', value); history.replaceState(null, '', url); };
  return <div className="prototype"><div className="concept-bar"><span className="prototype-label">Worktree concepts <Badge variant="outline" color="gray" size="xs">Mockup</Badge></span><SegmentedControl aria-label="Design concept" size="xs" value={concept} onChange={changeConcept} data={concepts}/><span className="revision">Revision 1</span></div>
    <div className="app-shell"><header className="app-header"><ActionIcon aria-label="Toggle sidebar" variant="subtle" color="gray" onClick={() => setSidebar(!sidebar)}><IconLayoutSidebar size={18}/></ActionIcon><span className="repo-name">pi-chat</span><IconChevronRight size={12} className="muted"/><WorkspaceSwitcher features={features} active={active} onSelect={selectFeature} onNew={() => setNewFeatureOpen(true)} onNewSession={newSession}/><div className="header-spacer"/><span className="header-status">{session.running ? 'Working' : 'Ready'}</span><Menu position="bottom-end"><Menu.Target><ActionIcon aria-label="Workspace actions" variant="subtle" color="gray"><IconCode size={18}/></ActionIcon></Menu.Target><Menu.Dropdown><Menu.Item onClick={() => setNotice('Mockup: would open this feature’s directory in your editor.')}>Open in editor</Menu.Item><Menu.Item onClick={() => setNotice(`Mockup path: ~/.worktrees/pi-chat/${active.branch.replaceAll('/', '-')}`)}>Show directory</Menu.Item></Menu.Dropdown></Menu><ActionIcon aria-label="New session in this feature" variant="subtle" color="gray" onClick={newSession}><IconPlus size={18}/></ActionIcon></header>
      <div className="app-body">{sidebar && <FeatureSidebar features={features} active={active} sessionId={session.id} concept={concept} onSelect={selectFeature} onSession={selectSession} onNew={() => setNewFeatureOpen(true)} onNewSession={newSession} onOverview={() => setOverview(true)}/>}
        <main className="main-workspace">{concept !== 'minimal' && <div className="feature-toolbar"><UnstyledButton className={overview && concept === 'overview' ? 'toolbar-active' : ''} onClick={() => { if (concept === 'overview') setOverview(true); }}><span>{active.name}</span></UnstyledButton><IconChevronRight size={12}/><span>{concept === 'overview' && overview ? 'Overview' : session.name}</span><div className="header-spacer"/><span className="changes-count">{active.files} files</span>{concept === 'overview' && !overview && <Button variant="subtle" color="gray" size="compact-xs" onClick={() => setOverview(true)}>Overview</Button>}</div>}
          {notice && <div className="notice"><span>{notice}</span><ActionIcon aria-label="Dismiss notice" variant="subtle" color="gray" size="sm" onClick={() => setNotice('')}><IconX size={14}/></ActionIcon></div>}
          {concept === 'overview' && overview ? <FeatureOverview feature={active} onSession={selectSession} onNewSession={newSession}/> : <Conversation key={session.id} feature={active} session={session} isNew={newSessionIds.includes(session.id)} conflict={conflict} onSend={text => setFeatures(features.map(f => f.id === active.id ? { ...f, sessions: f.sessions.map(s => s.id === session.id && newSessionIds.includes(s.id) ? { ...s, name: text.slice(0, 32) } : s) } : f))}/>}
        </main>
      </div>
    </div><NewFeatureDialog opened={newFeatureOpen} onClose={() => setNewFeatureOpen(false)} onCreate={(name, branch) => { const id = `feature-${features.length}`; const sid = `${id}-first`; setFeatures([...features, { id, name, branch, files: 0, sessions: [{ id: sid, name: 'New session' }] }]); setActiveId(id); setSessionId(sid); setNewSessionIds([...newSessionIds, sid]); setNewFeatureOpen(false); setOverview(concept === 'overview'); }}/>
  </div>;
}
