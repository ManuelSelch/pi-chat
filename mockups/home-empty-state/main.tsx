import '@mantine/core/styles.css';
import './styles.css';
import '../dev-toolbar/embed.css';
import { ActionIcon, Button, createTheme, MantineProvider, UnstyledButton } from '@mantine/core';
import { IconArrowLeft, IconChevronRight, IconClockPause, IconFolder, IconLayoutSidebar, IconLayoutSidebarRight, IconMessageCircle2, IconPlus, IconSettings } from '@tabler/icons-react';
import { Agentation } from 'agentation';
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { seedAgentationSettings } from '../dev-toolbar/agentation-settings';
import { Inbox, type Session } from './Inbox';

const params = new URLSearchParams(location.search);
const state = params.get('state');
const saved: Session = { title: 'Review the settings layout', project: 'pi-chat', branch: 'feat/settings', time: '1d', status: 'later' };
const initialRows: Session[] = state === 'empty' ? [] : state === 'populated' ? [
  { title: 'Review the project sidebar spacing', project: 'pi-chat', branch: 'feat/projects', time: '8m', status: 'ready' },
  { title: 'Add keyboard navigation to quick open', project: 'pi-chat', branch: 'feat/quick-open', time: '24m', status: 'ready' },
  { title: 'Run the session lifecycle checks', project: 'pi-chat', branch: 'test/session-lifecycle', time: '2m', status: 'working' },
  saved,
] : [saved];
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

function EmptyHome({ onNew }: { onNew: () => void }) {
  return <section className="empty-home" aria-labelledby="empty-heading" data-element="Home empty state">
    <div className="empty-mark" aria-hidden="true"><IconMessageCircle2 size={24} stroke={1.55} /></div>
    <h1 id="empty-heading">No active sessions</h1>
    <Button className="new-session" leftSection={<IconPlus size={17} stroke={1.8} />} onClick={onNew} data-element="New session action">New session</Button>
  </section>;
}

function HomeMockup() {
  const [showProjects, setShowProjects] = useState(() => !matchMedia('(max-width: 680px)').matches);
  const [rows, setRows] = useState(initialRows);
  const [session, setSession] = useState<string | null>(null);
  const hasActive = rows.some(row => row.status !== 'later');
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
          </section> : <div className="home-content">
            {hasActive ? <div className="inbox-toolbar">
              <ActionIcon size={28} color="gray" variant="light" aria-label="New session" onClick={() => setSession('New session')}><IconPlus size={17} /></ActionIcon>
            </div> : <EmptyHome onNew={() => setSession('New session')} />}
            {rows.length > 0 && <Inbox rows={rows} onOpen={openSession} onPark={row => changeStatus(row, 'later')} onArchive={row => setRows(current => current.filter(item => item !== row))} />}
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
