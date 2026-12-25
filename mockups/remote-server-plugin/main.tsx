import '@mantine/core/styles.css';
import './styles.css';
import '../dev-toolbar/embed.css';
import { ActionIcon, Button, Group, MantineProvider, Modal, TextInput, UnstyledButton } from '@mantine/core';
import { IconArrowUp, IconCheck, IconCircleCheck, IconCloudOff, IconDeviceLaptop, IconFolder, IconFolderOpen, IconGitBranch, IconLayoutSidebar, IconPlus, IconServer, IconSwitchHorizontal, IconTerminal2 } from '@tabler/icons-react';
import { useHotkeys } from '@mantine/hooks';
import { Agentation } from 'agentation';
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { seedAgentationSettings } from '../dev-toolbar/agentation-settings';
import { piChatTheme, piChatVariables } from '../remote-servers/pi-chat-theme';

type Server = { id: string; name: string; address: string; folders: string[] };
type Session = { id: string; serverId: string; folder: string; title: string };
type Dialog = 'servers' | 'add' | 'folder' | 'quick-open' | 'confirm' | null;
const params = new URLSearchParams(location.search);
const reviewState = params.get('state');
const pluginEnabled = reviewState !== 'disabled';
const initiallyOffline = reviewState === 'offline' || !pluginEnabled;
const remote: Server = { id: 'linux', name: 'Linux Box', address: 'https://linux-box.vpn', folders: ['~/projects/pi-chat', '~/projects/studiopilot'] };
const mac: Server = { id: 'mac', name: 'This Mac', address: 'Local server', folders: ['~/projects/pi-chat', '~/projects/studiopilot', '~/notes'] };
const seedSessions: Session[] = [
  { id: 'recovery', serverId: 'linux', folder: '~/projects/pi-chat', title: 'Review WebSocket recovery' },
  { id: 'shortcuts', serverId: 'mac', folder: '~/projects/pi-chat', title: 'Polish Home shortcuts' },
  { id: 'filters', serverId: 'mac', folder: '~/projects/studiopilot', title: 'Refine project filters' },
  { id: 'notes', serverId: 'mac', folder: '~/notes', title: 'Organize release notes' },
];
const displayNames: Record<string, string> = { 'pi-chat': 'Pi Chat', studiopilot: 'StudioPilot', notes: 'Notes' };
function folderName(path: string) {
  const name = path.split('/').pop() || path;
  return displayNames[name] ?? name;
}
const activity = ['Inspected the reconnect and session restore paths', 'Added a test for disconnecting mid-turn', 'Ran the reconnect tests: 8 passed', 'Finished reviewing session recovery'];
const quickOpenShortcut = /Mac/.test(navigator.platform) ? '⌘O' : 'Ctrl+O';

function HostIcon({ server }: { server: Server }) {
  return server.id === 'mac' ? <IconDeviceLaptop size={16} /> : <IconServer size={16} />;
}

function ServerDialog({ servers, active, onSwitch, onAdd, onClose }: { servers: Server[]; active: string; onSwitch: (id: string) => void; onAdd: () => void; onClose: () => void }) {
  return <Modal opened onClose={onClose} title="Switch server" centered>
    <div className="commands" aria-label="Saved servers" data-element="Saved server picker">
      {servers.map(server => <UnstyledButton key={server.id} className="command-row" aria-current={server.id === active ? 'true' : undefined} onClick={() => onSwitch(server.id)}>
        <HostIcon server={server} /><span>{server.name}</span>{server.id === active && <IconCheck size={15} aria-label="Current server" />}
      </UnstyledButton>)}
      <UnstyledButton className="command-row add-row" onClick={onAdd}><IconPlus size={16} />Add server…</UnstyledButton>
    </div>
  </Modal>;
}

function FolderDialog({ server, onClose, onOpen }: { server: Server; onClose: () => void; onOpen: (folder: string) => void }) {
  const [input, setInput] = useState('');
  const path = input.trim().replace(/\/+$/, '') || (input.trim() === '/' ? '/' : '');
  const [notFound, setNotFound] = useState(false);
  return <Modal opened onClose={onClose} title={`Open folder on ${server.name}`} centered>
    <form className="dialog" onSubmit={event => {
      event.preventDefault();
      if (server.folders.includes(path)) onOpen(path);
      else setNotFound(true);
    }}>
      <TextInput autoFocus label="Server folder path" placeholder="~/projects" value={input} onChange={event => { setInput(event.currentTarget.value); setNotFound(false); }} error={notFound ? 'Folder not found on this server.' : undefined} />
      <div className="folder-options" aria-label="Server folders">{server.folders.map(folder => <UnstyledButton type="button" className="project-row" data-active={path === folder} aria-pressed={path === folder} key={folder} onClick={() => { setInput(folder); setNotFound(false); }}><IconFolder size={16} />{folder}</UnstyledButton>)}</div>
      <Button type="submit" disabled={!path}>Open</Button>
    </form>
  </Modal>;
}

function QuickOpen({ connected, onClose, onOpenFolder, onSwitch, onReturn }: { connected: boolean; onClose: () => void; onOpenFolder: () => void; onSwitch?: () => void; onReturn?: () => void }) {
  const [query, setQuery] = useState('');
  const search = query.trim().toLowerCase().replace(/^\/\s*/, '');
  const commands = [
    { label: 'Open folder…', icon: IconFolderOpen, run: connected ? onOpenFolder : undefined },
    { label: 'Switch server…', icon: IconSwitchHorizontal, run: onSwitch },
    { label: 'Back to This Mac', icon: IconDeviceLaptop, run: onReturn },
  ].filter(command => command.run && command.label.toLowerCase().includes(search));
  return <Modal opened onClose={onClose} title="Quick Open" centered>
    <form className="dialog" onSubmit={event => { event.preventDefault(); commands[0]?.run?.(); }}>
      <TextInput data-autofocus aria-label="Search commands" placeholder="Search folders, worktrees, sessions and actions…" value={query} onChange={event => setQuery(event.currentTarget.value)} />
      <div className="commands">{commands.map(({ label, icon: Icon, run }) => <UnstyledButton type="button" className="command-row" key={label} onClick={run}><Icon size={16} />{label}</UnstyledButton>)}
      {commands.length === 0 && <span className="muted">No matching commands</span>}</div>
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
  const [selectedId, setSelectedId] = useState(initiallyOffline ? remote.id : mac.id);
  const [sessions, setSessions] = useState(seedSessions);
  const [selectedSessions, setSelectedSessions] = useState<Record<string, string>>({ linux: 'recovery', mac: 'shortcuts' });
  const [remoteOffline, setRemoteOffline] = useState(initiallyOffline);
  const [dialog, setDialog] = useState<Dialog>(initiallyOffline ? null : 'quick-open');
  const [pendingId, setPendingId] = useState<string>();
  useHotkeys([
    ['mod+O', () => { if (!dialog) setDialog('quick-open'); }],
    ['mod+shift+O', () => { if (!dialog) setDialog('quick-open'); }],
    ['mod+K', () => { if (!dialog) setDialog('quick-open'); }],
  ]);
  const [nav, setNav] = useState(true);
  const [draft, setDraft] = useState('');
  const [prompts, setPrompts] = useState<Record<string, string[]>>({});
  const server = servers.find(item => item.id === selectedId) ?? remote;
  const serverSessions = sessions.filter(session => session.serverId === server.id);
  const session = serverSessions.find(item => item.id === selectedSessions[server.id]);
  const folders = [...new Set(serverSessions.map(item => item.folder))];
  const project = session && folderName(session.folder);
  const sampleSession = session?.id === 'recovery';
  const offline = server.id === remote.id && remoteOffline;
  const shownActivity = 2;
  const sessionKey = session?.id ?? '';
  function switchTo(id: string) {
    if (id !== selectedId) { setSelectedId(id); setDraft(''); }
    setDialog(null);
  }
  function requestSwitch(id: string) {
    if (id !== selectedId && draft) { setPendingId(id); setDialog('confirm'); }
    else switchTo(id);
  }
  function selectSession(id: string) {
    setSelectedSessions(current => ({ ...current, [server.id]: id }));
    setDraft('');
  }
  function openFolder(folder: string) {
    const id = `session-${sessions.length}`;
    setSessions(current => [{ id, serverId: server.id, folder, title: 'New session' }, ...current]);
    selectSession(id);
    setDialog(null);
  }
  return <div className="workspace" data-nav={nav}>
    {nav && <aside className="sidebar">
      <div className="section-label">Projects</div>
      {folders.length === 0 && <p className="no-projects">No sessions on this server</p>}
      {folders.map(folder => <section key={folder} className="session-group" aria-label={folderName(folder)}>
        <div className="project-row"><IconFolder size={16} /><span>{folderName(folder)}</span></div>
        {serverSessions.filter(item => item.folder === folder).map(item => <UnstyledButton key={item.id} className="session-row" aria-current={session?.id === item.id ? 'true' : undefined} disabled={offline} onClick={() => selectSession(item.id)}>
          <i className="dot" data-status={offline ? 'unreachable' : item.id === 'recovery' && shownActivity !== activity.length ? 'running' : 'idle'} /><span>{item.title}</span>
        </UnstyledButton>)}
      </section>)}
    </aside>}
    <main className="main">
      <header className="workspace-header">
        <ActionIcon variant="subtle" color="gray" aria-label={nav ? 'Hide sidebar' : 'Show sidebar'} onClick={() => setNav(!nav)}><IconLayoutSidebar size={17} /></ActionIcon>
        {project && <><strong>{project}</strong>{sampleSession && <span className="branch muted"><IconGitBranch size={14} /> fix/ws-recovery</span>}</>}
      </header>
      {offline ? <div className="empty" data-element="Connection recovery without the plugin">
        <IconCloudOff size={28} />
        <h1>{server.name} is unreachable</h1>
        <p>Check your VPN connection and that the server is running.</p>
        <Group gap="xs" justify="center"><Button variant="default" size="compact-sm" onClick={() => setRemoteOffline(false)}>Retry connection</Button>
          <Button size="compact-sm" onClick={() => requestSwitch(mac.id)}>Back to This Mac</Button></Group>
      </div> : !session ? <div className="empty"><IconFolder size={28} /><h1>No sessions on {server.name}</h1><p>Open Quick Open with <kbd>{quickOpenShortcut}</kbd> to start a session.</p></div> : <>
        <section className="transcript" aria-label="Session transcript">
          <div className="session-heading"><h1>{session.title}</h1>{sampleSession && <span className="agent-status" role="status"><i className="dot" data-status={shownActivity === activity.length ? 'connected' : 'running'} />{shownActivity === activity.length ? 'Finished' : 'Running'}</span>}</div>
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
    {dialog === 'servers' && <ServerDialog servers={servers} active={server.id} onSwitch={requestSwitch} onAdd={() => setDialog('add')} onClose={() => setDialog(null)} />}
    {dialog === 'add' && <AddServerDialog onClose={() => setDialog('servers')} onAdd={(name, address) => {
      const id = `server-${servers.length}`;
      setServers(current => [...current, { id, name, address, folders: ['~/projects/pi-chat'] }]);
      requestSwitch(id);
    }} />}
    {dialog === 'confirm' && <Modal opened onClose={() => setDialog(null)} title="Switch servers?" centered>
      <p className="muted">Switching discards unsent drafts. Running sessions stay on their server.</p>
      <Group justify="end"><Button variant="default" onClick={() => setDialog(null)}>Cancel</Button><Button onClick={() => pendingId && switchTo(pendingId)}>Continue</Button></Group>
    </Modal>}
    {dialog === 'quick-open' && <QuickOpen connected={!offline} onClose={() => setDialog(null)} onOpenFolder={() => setDialog('folder')}
      onSwitch={pluginEnabled ? () => setDialog('servers') : undefined} onReturn={server.id !== mac.id ? () => requestSwitch(mac.id) : undefined} />}
    {dialog === 'folder' && <FolderDialog server={server} onClose={() => setDialog(null)} onOpen={openFolder} />}
  </div>;
}

if (params.get('embed') === '1') document.body.dataset.devPreview = 'true';
if (import.meta.env.DEV) seedAgentationSettings();
createRoot(document.getElementById('root')!).render(<MantineProvider defaultColorScheme="auto" theme={piChatTheme} cssVariablesResolver={piChatVariables}>
  <Workspace />{import.meta.env.DEV && <Agentation className="mockup-annotation-toolbar" />}
</MantineProvider>);
