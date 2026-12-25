import '@mantine/core/styles.css';
import './styles.css';
import '../dev-toolbar/embed.css';
import { ActionIcon, Button, createTheme, Loader, MantineProvider, Menu, Modal, UnstyledButton } from '@mantine/core';
import { IconArrowsMaximize, IconArrowsMinimize, IconChevronDown, IconChevronRight, IconCode, IconDots, IconFile, IconFiles, IconGitBranch, IconGitPullRequest, IconLayoutDashboard, IconLayoutSidebarRight, IconPlayerStop, IconSend, IconTerminal2, IconAlertCircle } from '@tabler/icons-react';
import { Agentation } from 'agentation';
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { seedAgentationSettings } from '../dev-toolbar/agentation-settings';

type Launch = 'stopped' | 'starting' | 'ready' | 'failed';
type Panel = 'Files' | 'Changes' | 'Dashboard';
const params = new URLSearchParams(location.search);
const firstState = params.get('state');
const initialLaunch = firstState === 'ready' || firstState === 'failed' ? firstState : 'stopped';
const sessions = ['Review setup', 'Refine filters'];
const launchUrl = 'http://localhost:4173';
const recipe = 'npm run dashboard';
const theme = createTheme({ primaryColor: 'blue', defaultRadius: 'sm', fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif' });

function ProjectDashboard() {
  const metrics = [['Open tasks', '12'], ['In review', '4'], ['Done this week', '7']];
  const activity = [
    ['Review project filters', 'In review', 'Today'],
    ['Update setup guide', 'Done', 'Yesterday'],
    ['Add empty state', 'Open', 'Yesterday'],
  ];
  return <section className="dashboard" aria-label="Example project dashboard" data-element="Embedded project dashboard">
    <div className="app-bar"><span className="app-logo">S</span><strong>StudioPilot</strong><span className="app-env">Development</span></div>
    <div className="dashboard-content">
      <h1>Project overview</h1>
      <div className="metrics">{metrics.map(([label, count]) => <div className="metric" key={label}><span>{label}</span><strong>{count}</strong></div>)}</div>
      <section className="activity" aria-label="Recent activity"><h2>Recent activity</h2>{activity.map(([label, status, date]) => <div className="activity-row" key={label}><span>{label}</span><span className="activity-state" data-status={status}>{status}</span><time>{date}</time></div>)}</section>
    </div>
  </section>;
}

function DashboardPanel({ launch, onStart, onLogs }: { launch: Launch; onStart: () => void; onLogs: () => void }) {
  if (launch === 'ready') return <ProjectDashboard />;
  return <div className="launch-area" data-element="Dashboard launch state">
    {launch === 'starting' ? <div className="launch-message" role="status"><Loader size="sm" /><strong>Starting Dashboard…</strong><span>Waiting for localhost:4173</span></div>
      : launch === 'failed' ? <div className="launch-message"><IconAlertCircle size={24} className="failure-icon" /><strong>Dashboard couldn’t start</strong><span>Port 4173 is already in use.</span><div className="launch-buttons"><Button size="compact-sm" onClick={onStart}>Retry</Button><Button size="compact-sm" variant="default" onClick={onLogs}>View logs</Button></div></div>
      : <div className="launch-message"><IconLayoutDashboard size={23} /><strong>Dashboard is stopped</strong><Button size="compact-sm" onClick={onStart}>Start Dashboard</Button></div>}
  </div>;
}

function Workspace() {
  const [session, setSession] = useState(sessions[0]);
  const [panel, setPanel] = useState<Panel>(initialLaunch === 'stopped' ? 'Files' : 'Dashboard');
  const [launch, setLaunch] = useState<Launch>(initialLaunch);
  const [visible, setVisible] = useState(true);
  const [expanded, setExpanded] = useState(false);
  const [modal, setModal] = useState<'recipe' | 'logs' | null>(null);

  useEffect(() => {
    if (launch !== 'starting') return;
    const timer = window.setTimeout(() => setLaunch('ready'), 1400);
    return () => window.clearTimeout(timer);
  }, [launch]);

  function selectPanel(next: Panel) {
    setPanel(next);
    if (next === 'Dashboard' && launch === 'stopped') setLaunch('starting');
  }

  return <div className="workspace">
    <header className="workspace-header">
      <span className="project-name">StudioPilot</span><IconChevronRight size={13} className="muted" /><span className="branch"><IconGitBranch size={13} /> main</span>
      <Menu position="bottom-start" withinPortal>
        <Menu.Target><UnstyledButton className="session-picker" aria-label={`Switch session, current: ${session}`}>{session}<IconChevronDown size={14} /></UnstyledButton></Menu.Target>
        <Menu.Dropdown>{sessions.map(item => <Menu.Item key={item} onClick={() => setSession(item)}>{item}</Menu.Item>)}</Menu.Dropdown>
      </Menu>
      <div className="header-actions">
        <span className="agent-status"><i />Ready</span>
        {visible && <ActionIcon variant="subtle" color="gray" aria-label={expanded ? 'Restore split view' : 'Expand side panel'} onClick={() => setExpanded(!expanded)}>{expanded ? <IconArrowsMinimize size={17} /> : <IconArrowsMaximize size={17} />}</ActionIcon>}
        <ActionIcon variant={visible ? 'light' : 'subtle'} color="gray" aria-label={visible ? 'Hide side panel' : 'Show side panel'} aria-pressed={visible} onClick={() => { setVisible(!visible); setExpanded(false); }}><IconLayoutSidebarRight size={17} /></ActionIcon>
      </div>
    </header>
    <main className="workspace-body" data-visible={visible} data-expanded={expanded}>
      <section className="chat-column" aria-label="Session transcript">
        <div className="transcript">
          <div className="message user-message">{session === sessions[0] ? 'Check whether the project setup notes are up to date.' : 'Review the task filters in the project overview.'}</div>
          <div className="message assistant-message">{session === sessions[0] ? 'The setup notes match the current project scripts. I’d leave them as they are.' : 'Open and In review are separate filters. The default still shows all tasks.'}</div>
        </div>
        <div className="composer-area"><div className="composer"><span>Message Pi…</span><IconSend size={16} /></div><div className="workspace-path">StudioPilot / main</div></div>
      </section>
      {visible && <section className="side-panel" aria-label="Workspace side panel">
        <div className="panel-bar">
          <div className="panel-tabs" role="group" aria-label="Side panel views">
            {([['Files', IconFiles], ['Changes', IconGitPullRequest], ['Dashboard', IconLayoutDashboard]] as const).map(([name, Icon]) => <UnstyledButton key={name} className="panel-tab" aria-pressed={panel === name} data-element={`${name} tab`} onClick={() => selectPanel(name)}><Icon size={15} />{name}{name === 'Dashboard' && <i className="status-dot" data-launch={launch} aria-label={launch} />}</UnstyledButton>)}
          </div>
          {panel === 'Dashboard' && <Menu position="bottom-end" withinPortal>
            <Menu.Target><ActionIcon variant="subtle" color="gray" aria-label="Dashboard options"><IconDots size={17} /></ActionIcon></Menu.Target>
            <Menu.Dropdown>
              <Menu.Item leftSection={<IconCode size={15} />} onClick={() => setModal('recipe')}>View launch setup</Menu.Item>
              {launch !== 'stopped' && <Menu.Item leftSection={<IconTerminal2 size={15} />} onClick={() => setModal('logs')}>View logs</Menu.Item>}
              {(launch === 'ready' || launch === 'starting') && <Menu.Item color="red" leftSection={<IconPlayerStop size={15} />} onClick={() => setLaunch('stopped')}>Stop Dashboard</Menu.Item>}
            </Menu.Dropdown>
          </Menu>}
        </div>
        {panel === 'Files' && <div className="file-list"><span>StudioPilot</span>{['README.md', 'package.json', 'dashboard/'].map(name => <div key={name}><IconFile size={15} />{name}</div>)}</div>}
        {panel === 'Changes' && <div className="empty-panel">No uncommitted changes</div>}
        {panel === 'Dashboard' && <>
          {launch === 'ready' && <div className="preview-address"><span className="status-dot" data-launch="ready" /><span>{launchUrl}</span></div>}
          <DashboardPanel launch={launch} onStart={() => setLaunch('starting')} onLogs={() => setModal('logs')} />
        </>}
      </section>}
    </main>
    <Modal opened={modal !== null} onClose={() => setModal(null)} title={modal === 'recipe' ? 'Dashboard launch setup' : 'Dashboard logs'} centered>
      {modal === 'recipe' ? <dl className="recipe"><dt>Command</dt><dd><code>{recipe}</code></dd><dt>Directory</dt><dd>Current checkout</dd><dt>URL</dt><dd><code>{launchUrl}</code></dd></dl>
        : <pre className="logs">{`$ ${recipe}\n${launch === 'failed' ? 'Error: Port 4173 is already in use.' : launch === 'starting' ? 'Starting local server…' : `Listening on ${launchUrl}`}`}</pre>}
    </Modal>
  </div>;
}

if (params.get('embed') === '1') document.body.dataset.devPreview = 'true';
if (import.meta.env.DEV) seedAgentationSettings();
createRoot(document.getElementById('root')!).render(<MantineProvider theme={theme} forceColorScheme="dark"><Workspace />{import.meta.env.DEV && <Agentation className="mockup-annotation-toolbar" />}</MantineProvider>);
