import '@mantine/core/styles.css';
import './styles.css';
import '../dev-toolbar/embed.css';
import { ActionIcon, Button, createTheme, MantineProvider, UnstyledButton } from '@mantine/core';
import { IconArrowLeft, IconChevronRight, IconClockPause, IconFolder, IconLayoutSidebar, IconLayoutSidebarRight, IconSettings } from '@tabler/icons-react';
import { Agentation } from 'agentation';
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { seedAgentationSettings } from '../dev-toolbar/agentation-settings';
import { Inbox, type Session } from './Inbox';
import piMakeLogo from './pi.svg';

const params = new URLSearchParams(location.search);
const state = params.get('state');
const saved: Session = { title: 'Review the settings layout', project: 'pi-chat', branch: 'feat/settings', time: '1d', status: 'later' };
const blocked: Session = { title: 'Approve the preview configuration', project: 'pi-chat', branch: 'feat/preview-config', time: '5m', status: 'blocked' };
const ready: Session[] = [
  { title: 'Review the project sidebar spacing', project: 'pi-chat', branch: 'feat/projects', time: '8m', status: 'ready' },
  { title: 'Add keyboard navigation to quick open', project: 'pi-chat', branch: 'feat/quick-open', time: '24m', status: 'ready' },
];
const working: Session[] = [
  ['Run the session lifecycle checks', 'test/session-lifecycle', '2m'],
  ['Index workspace commands', 'feat/command-index', '3m'],
  ['Check narrow preview layouts', 'fix/narrow-previews', '4m'],
  ['Trace the project startup flow', 'docs/project-startup', '4m'],
  ['Update conversation export fixtures', 'test/export-fixtures', '5m'],
  ['Investigate stale branch indicators', 'fix/branch-indicators', '6m'],
  ['Run the inbox keyboard tests', 'test/inbox-navigation', '7m'],
  ['Polish the settings panel', 'feat/settings-panel', '9m'],
].map(([title, branch, time]) => ({ title, branch, time, project: 'pi-chat', status: 'working' }));
const initialRows: Session[] = state === 'busy' ? [blocked, ...ready, ...working, saved]
  : state === 'populated' ? [blocked, ...ready, working[0], saved] : state === 'empty' ? [] : [saved];
const theme = createTheme({ fontFamily: 'system-ui, sans-serif', defaultRadius: 'md' });

function ProjectsSidebar({ rows, onOpen }: { rows: Session[]; onOpen: (row: Session) => void }) {
  const [laterOpen, setLaterOpen] = useState(false);
  const [projectOpen, setProjectOpen] = useState(true);
  const active = rows.filter(row => row.status !== 'later');
  const later = rows.filter(row => row.status === 'later');
  const rowButton = (row: Session) => <UnstyledButton key={row.title} className="sidebar-session" onClick={() => onOpen(row)}>
    <i className="status-dot" data-status={row.status} aria-hidden="true" /><span>{row.title}</span>
  </UnstyledButton>;
  return <aside className="projects" aria-label="Projects" data-element="Projects sidebar">
    <h2>Projects</h2>
    {active.length ? <>
      <UnstyledButton className="sidebar-project" aria-expanded={projectOpen} aria-controls="sidebar-active" onClick={() => setProjectOpen(!projectOpen)}>
        <IconChevronRight className="chevron" size={13} /><IconFolder size={15} />pi-chat
      </UnstyledButton>
      <div id="sidebar-active" hidden={!projectOpen}>{active.map(rowButton)}</div>
    </> : <p>No projects yet</p>}
    <div className="sidebar-bottom">
      {later.length > 0 && <>
        <UnstyledButton className="sidebar-later" aria-expanded={laterOpen} aria-controls="sidebar-saved" onClick={() => setLaterOpen(!laterOpen)}>
          <IconChevronRight className="chevron" size={13} /><IconClockPause size={15} stroke={1.6} /><span>Later</span><small>{later.length}</small>
        </UnstyledButton>
        <div id="sidebar-saved" hidden={!laterOpen}>{later.map(rowButton)}</div>
      </>}
      <span className="settings-chrome" aria-hidden="true"><IconSettings size={17} stroke={1.6} /></span>
    </div>
  </aside>;
}

function HomeMasthead() {
  return <header className="home-masthead" data-element="Home masthead">
    <img className="home-mark" src={piMakeLogo} alt="Pi Make" data-element="Pi Make logo" />
    <h1>Let’s cook</h1>
  </header>;
}

function HomeMockup() {
  const [showProjects, setShowProjects] = useState(() => !matchMedia('(max-width: 680px)').matches);
  const [rows, setRows] = useState(initialRows);
  const [session, setSession] = useState<string | null>(null);
  const changeStatus = (row: Session, status: Session['status']) => setRows(current => current.map(item => item === row ? { ...item, status } : item));
  const openSession = (row: Session) => {
    if (row.status === 'later') changeStatus(row, 'ready');
    setSession(row.title);
  };
  return <div className="desktop">
    <div className="window">
      <div className="titlebar" aria-hidden="true"><i /><i /><i /></div>
      <header className="toolbar">
        <ActionIcon variant="subtle" color="gray" aria-label="Toggle projects sidebar" aria-expanded={showProjects} onClick={() => setShowProjects(!showProjects)}>
          <IconLayoutSidebar size={17} stroke={1.6} />
        </ActionIcon>
        {session ? <UnstyledButton className="back-home" onClick={() => setSession(null)}><IconArrowLeft size={14} />Home</UnstyledButton> : <span>Home</span>}
        <span className="right-chrome" aria-hidden="true"><IconLayoutSidebarRight size={17} stroke={1.6} /></span>
      </header>
      <div className="workspace">
        {showProjects && <ProjectsSidebar rows={rows} onOpen={openSession} />}
        <main className="main-pane">
          {session ? <section className="session-preview" aria-labelledby="session-title">
            <h1 id="session-title">{session}</h1>
            <p>Session preview</p>
            <Button variant="default" onClick={() => setSession(null)}>Back to Home</Button>
          </section> : <div className="home-content" data-has-inbox={rows.length > 0}>
            <HomeMasthead />
            {rows.length > 0 && <Inbox rows={rows} initiallyWorkingOpen={state === 'busy'} onOpen={openSession} onPark={row => changeStatus(row, 'later')} onArchive={row => setRows(current => current.filter(item => item !== row))} />}
          </div>}
        </main>
      </div>
    </div>
  </div>;
}

if (params.get('embed') === '1') document.body.dataset.devPreview = 'true';
if (import.meta.env.DEV) seedAgentationSettings();
createRoot(document.getElementById('root')!).render(
  <MantineProvider theme={theme} forceColorScheme="dark">
    <HomeMockup />
    {import.meta.env.DEV && <Agentation className="mockup-annotation-toolbar" />}
  </MantineProvider>
);
