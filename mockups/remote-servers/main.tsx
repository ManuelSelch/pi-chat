import '@mantine/core/styles.css';
import './styles.css';
import '../dev-toolbar/embed.css';
import { ActionIcon, Button, createTheme, MantineProvider, Menu, Modal, SegmentedControl, TextInput, UnstyledButton } from '@mantine/core';
import { IconArrowUp, IconCheck, IconChevronDown, IconCircleCheck, IconCloudOff, IconDeviceLaptop, IconFolder, IconGitBranch, IconLayoutSidebar, IconMoon, IconPlus, IconServer, IconTerminal2 } from '@tabler/icons-react';
import { Agentation } from 'agentation';
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { seedAgentationSettings } from '../dev-toolbar/agentation-settings';

type Server = { id: string; name: string; address: string; projects: string[] };
type View = 'connected' | 'away' | 'unreachable';
const params = new URLSearchParams(location.search);
const initiallyOffline = params.get('state') === 'offline';
const remote: Server = { id: 'linux', name: 'Linux Box', address: 'https://linux-box.vpn', projects: ['Pi Chat'] };
const mac: Server = { id: 'mac', name: 'This Mac', address: 'Local server', projects: ['Pi Chat', 'StudioPilot', 'Notes'] };
const activity = ['Inspected the reconnect and session restore paths', 'Added a test for disconnecting mid-turn', 'Ran the reconnect tests: 8 passed', 'Finished reviewing session recovery'];
const theme = createTheme({ primaryColor: 'blue', defaultRadius: 'sm', fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif' });

function HostIcon({ server }: { server: Server }) {
  return server.id === 'mac' ? <IconDeviceLaptop size={16} /> : <IconServer size={16} />;
}

function ServerMenu({ servers, server, view, switchTo, onAdd, onSleep }: { servers: Server[]; server: Server; view: View; switchTo: (id: string) => void; onAdd: () => void; onSleep: () => void }) {
  return <Menu position="bottom-start" width={252} shadow="md">
    <Menu.Target><UnstyledButton className="server-picker" aria-label={`Switch server, current server ${server.name}`} data-element="Saved server switcher">
      <span className="host-tile"><HostIcon server={server} /></span><span className="server-summary"><strong>{server.name}</strong><small><i className="dot" data-status={view} />{view === 'connected' ? 'Connected' : view === 'away' ? 'Client disconnected' : 'Unreachable'}</small></span><IconChevronDown className="muted" size={14} />
    </UnstyledButton></Menu.Target>
    <Menu.Dropdown>
      <Menu.Label>Servers</Menu.Label>
      {servers.map(item => <Menu.Item key={item.id} leftSection={<HostIcon server={item} />} rightSection={item.id === server.id ? <IconCheck size={14} /> : undefined} onClick={() => switchTo(item.id)}>{item.name}</Menu.Item>)}
      <Menu.Divider />
      <Menu.Item leftSection={<IconPlus size={16} />} onClick={onAdd}>Add server</Menu.Item>
      {server.id === remote.id && view === 'connected' && <Menu.Item leftSection={<IconMoon size={16} />} onClick={onSleep}>Simulate laptop sleep</Menu.Item>}
    </Menu.Dropdown>
  </Menu>;
}

function ProjectDialog({ server, onClose, onAdd }: { server: Server; onClose: () => void; onAdd: (name: string) => void }) {
  const [mode, setMode] = useState('folder');
  const [input, setInput] = useState('');
  const isFolder = mode === 'folder';
  return <Modal opened onClose={onClose} title={`Add project on ${server.name}`} centered>
    <form className="dialog" onSubmit={event => {
      event.preventDefault();
      const name = input.trim().replace(/\/+$/, '').split(/[/:]/).pop()?.replace(/\.git$/, '');
      if (name) onAdd(name);
    }}>
      <SegmentedControl fullWidth value={mode} onChange={value => { setMode(value); setInput(''); }} data={[{ value: 'folder', label: 'Existing folder' }, { value: 'clone', label: 'Clone repository' }]} />
      <TextInput autoFocus required label={isFolder ? 'Folder on server' : 'Git URL'} placeholder={isFolder ? '~/projects/studiopilot' : 'git@github.com:acme/studiopilot.git'} value={input} onChange={event => setInput(event.currentTarget.value)} />
      {!isFolder && <p className="muted dialog-note">Clones into ~/projects on {server.name} using that server’s Git credentials.</p>}
      <Button type="submit" disabled={!input.trim()}>{isFolder ? 'Open folder' : 'Clone on server'}</Button>
    </form>
  </Modal>;
}

function AddServerDialog({ onClose, onAdd }: { onClose: () => void; onAdd: (name: string, address: string) => void }) {
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  return <Modal opened onClose={onClose} title="Add server" centered>
    <form className="dialog" onSubmit={event => { event.preventDefault(); if (name.trim() && address.trim()) onAdd(name.trim(), address.trim()); }}>
      <TextInput autoFocus required label="Name" placeholder="Build server" value={name} onChange={event => setName(event.currentTarget.value)} />
      <TextInput required type="url" label="Pi Chat URL" placeholder="https://build-box.vpn" value={address} onChange={event => setAddress(event.currentTarget.value)} />
      <Button type="submit" disabled={!name.trim() || !address.trim()}>Connect</Button>
    </form>
  </Modal>;
}

function Workspace() {
  const [servers, setServers] = useState([mac, remote]);
  const [selectedId, setSelectedId] = useState(remote.id);
  const [projects, setProjects] = useState<Record<string, string>>({ linux: 'Pi Chat', mac: 'Pi Chat' });
  const [view, setView] = useState<View>(initiallyOffline ? 'unreachable' : 'connected');
  const [dialog, setDialog] = useState<'server' | 'project' | null>(null);
  const [started, setStarted] = useState(Date.now);
  const [elapsed, setElapsed] = useState(0);
  const [nav, setNav] = useState(true);
  const [draft, setDraft] = useState('');
  const [prompts, setPrompts] = useState<Record<string, string[]>>({});
  const server = servers.find(item => item.id === selectedId) ?? remote;
  const project = projects[server.id];
  const sampleSession = server.id === remote.id && project === 'Pi Chat';
  const shownActivity = Math.min(activity.length, 2 + Math.floor(elapsed / 5_000));
  const sessionTitle = sampleSession ? 'Review WebSocket recovery' : 'New session';
  const sessionKey = JSON.stringify([server.id, project]);
  function switchTo(id: string) {
    setSelectedId(id);
    setView(id === remote.id && initiallyOffline ? 'unreachable' : 'connected');
    setDraft('');
  }
  function attachProject(name: string) {
    setServers(current => current.map(item => item.id === server.id && !item.projects.includes(name) ? { ...item, projects: [...item.projects, name] } : item));
    setProjects(current => ({ ...current, [server.id]: name }));
    setDraft('');
    setDialog(null);
  }
  return <div className="workspace" data-nav={nav}>
    {nav && <aside className="sidebar">
      <div className="brand"><span className="pi-mark">π</span>Pi Chat</div>
      <ServerMenu servers={servers} server={server} view={view} switchTo={switchTo} onAdd={() => setDialog('server')} onSleep={() => { setStarted(Date.now()); setView('away'); }} />
      <div className="section-label"><span>Projects</span><ActionIcon variant="subtle" color="gray" size="sm" disabled={view !== 'connected'} onClick={() => setDialog('project')} aria-label={`Add project on ${server.name}`}><IconPlus size={16} /></ActionIcon></div>
      {server.projects.length === 0 && <p className="no-projects">No projects on this server</p>}
      {server.projects.map(name => <UnstyledButton key={name} className="project-row" data-active={project === name} aria-pressed={project === name} disabled={view !== 'connected'} onClick={() => { setProjects(current => ({ ...current, [server.id]: name })); setDraft(''); }}><IconFolder size={16} />{name}</UnstyledButton>)}
      {sampleSession && <div className="section-label sessions-label">Sessions</div>}
      {sampleSession && <div className="session-row"><i className="dot" data-status={view !== 'connected' ? view : shownActivity === activity.length ? 'connected' : 'running'} /><span>{sessionTitle}</span></div>}
    </aside>}
    <main className="main">
      <header className="workspace-header">
        <ActionIcon variant="subtle" color="gray" aria-label={nav ? 'Hide sidebar' : 'Show sidebar'} onClick={() => setNav(!nav)}><IconLayoutSidebar size={17} /></ActionIcon>
        {project && <><strong>{project}</strong>{sampleSession && <span className="branch muted"><IconGitBranch size={14} /> fix/ws-recovery</span>}</>}
        <span className="header-host" data-element="Execution host in session header"><HostIcon server={server} />{server.name}</span>
      </header>
      {view !== 'connected' ? <div className="empty" data-element="Disconnected client state">
        {view === 'away' ? <IconMoon size={28} /> : <IconCloudOff size={28} />}
        <h1>{view === 'away' ? 'Laptop asleep' : `${server.name} is unreachable`}</h1>
        <p>{view === 'away' ? `This client is disconnected. Your agent keeps running on ${server.name}.` : 'Check your VPN connection and that the server is running.'}</p>
        <Button size="compact-sm" onClick={() => { if (view === 'away') setElapsed(current => current + Math.max(Date.now() - started, 5_000)); setView('connected'); }}>{view === 'away' ? 'Wake & reconnect' : 'Retry connection'}</Button>
      </div> : !project ? <div className="empty"><IconFolder size={28} /><h1>No project selected</h1><Button size="compact-sm" onClick={() => setDialog('project')}>Add project</Button></div> : <>
        <section className="transcript" aria-label="Session transcript">
          <div className="session-heading"><h1>{sessionTitle}</h1>{sampleSession && <span className="agent-status" role="status"><i className="dot" data-status={shownActivity === activity.length ? 'connected' : 'running'} />{shownActivity === activity.length ? 'Finished' : 'Running'}</span>}</div>
          {sampleSession && <><div className="user-message">Review WebSocket recovery. Check what happens when the client disconnects mid-turn.</div>
            <p className="reply">I’ll check how the session reattaches after a disconnect and cover the case where a response is still streaming.</p>
            <div className="progress" data-element="Agent activity on the remote server"><div className="progress-title"><IconTerminal2 size={16} />Agent activity</div>{activity.slice(0, shownActivity).map(step => <div key={step} className="step"><IconCircleCheck size={15} />{step}</div>)}</div></>}
          {(prompts[sessionKey] ?? []).map((prompt, index) => <div className="user-message" key={index}>{prompt}</div>)}
        </section>
        <div className="composer-area"><form className="composer" onSubmit={event => { event.preventDefault(); if (!draft.trim()) return; setPrompts(current => ({ ...current, [sessionKey]: [...(current[sessionKey] ?? []), draft.trim()] })); setDraft(''); }}>
          <textarea aria-label={`Message agent on ${server.name}`} placeholder="Message Pi…" value={draft} onChange={event => setDraft(event.currentTarget.value)} /><ActionIcon type="submit" aria-label="Send message" disabled={!draft.trim()}><IconArrowUp size={16} /></ActionIcon>
        </form></div>
      </>}
    </main>
    {dialog === 'server' && <AddServerDialog onClose={() => setDialog(null)} onAdd={(name, address) => {
      const id = `server-${servers.length}`;
      setServers(current => [...current, { id, name, address, projects: [] }]);
      switchTo(id);
      setDialog(null);
    }} />}
    {dialog === 'project' && <ProjectDialog server={server} onClose={() => setDialog(null)} onAdd={attachProject} />}
  </div>;
}

if (params.get('embed') === '1') document.body.dataset.devPreview = 'true';
if (import.meta.env.DEV) seedAgentationSettings();
createRoot(document.getElementById('root')!).render(<MantineProvider defaultColorScheme="dark" forceColorScheme="dark" theme={theme}>
  <Workspace />{import.meta.env.DEV && <Agentation className="mockup-annotation-toolbar" />}
</MantineProvider>);
