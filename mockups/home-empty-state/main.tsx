import '@mantine/core/styles.css';
import './styles.css';
import '../dev-toolbar/embed.css';
import { ActionIcon, Button, createTheme, MantineProvider, UnstyledButton } from '@mantine/core';
import { IconArrowLeft, IconArrowUpRight, IconChevronRight, IconClockPause, IconLayoutSidebar, IconLayoutSidebarRight, IconMessageCircle2, IconPlus, IconSettings } from '@tabler/icons-react';
import { Agentation } from 'agentation';
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { seedAgentationSettings } from '../dev-toolbar/agentation-settings';

const params = new URLSearchParams(location.search);
const hasSaved = params.get('state') !== 'empty';
const savedTitle = 'Review the settings layout';
const theme = createTheme({ fontFamily: 'system-ui, sans-serif', defaultRadius: 'md' });

function SavedSession({ onOpen }: { onOpen: () => void }) {
  return <UnstyledButton className="saved-row" onClick={onOpen} data-element="Saved session">
    <IconMessageCircle2 size={17} stroke={1.6} />
    <span><strong>{savedTitle}</strong><small>pi-chat</small></span>
    <IconArrowUpRight className="row-arrow" size={15} stroke={1.6} />
  </UnstyledButton>;
}

function ProjectsSidebar({ onOpenSaved }: { onOpenSaved: () => void }) {
  const [laterOpen, setLaterOpen] = useState(false);
  return <aside className="projects" aria-label="Projects" data-element="Projects sidebar">
    <h2>Projects</h2>
    <p>No projects yet</p>
    <div className="sidebar-bottom">
      {hasSaved && <>
        <UnstyledButton className="sidebar-later" aria-expanded={laterOpen} aria-controls="sidebar-saved" onClick={() => setLaterOpen(!laterOpen)}>
          <IconChevronRight className="chevron" size={13} /><IconClockPause size={15} stroke={1.6} /><span>Later</span><small>1</small>
        </UnstyledButton>
        <div id="sidebar-saved" hidden={!laterOpen}><SavedSession onOpen={onOpenSaved} /></div>
      </>}
      <span className="settings-chrome" aria-hidden="true"><IconSettings size={17} stroke={1.6} /></span>
    </div>
  </aside>;
}

function EmptyHome({ onNew, onOpenSaved, laterOpen, onToggleLater }: {
  onNew: () => void; onOpenSaved: () => void; laterOpen: boolean; onToggleLater: () => void;
}) {
  return <section className="empty-home" aria-labelledby="empty-heading" data-element="Home empty state">
    <div className="empty-mark" aria-hidden="true"><IconMessageCircle2 size={24} stroke={1.55} /></div>
    <h1 id="empty-heading">No active sessions</h1>
    <Button className="new-session" leftSection={<IconPlus size={17} stroke={1.8} />} onClick={onNew} data-element="New session action">New session</Button>
    {hasSaved && <div className="home-later" data-element="Saved session disclosure">
      <UnstyledButton className="saved-toggle" aria-expanded={laterOpen} aria-controls="home-saved" onClick={onToggleLater}>
        <IconClockPause size={16} stroke={1.65} />
        {laterOpen ? 'Hide saved session' : 'View 1 saved session'}
        <IconChevronRight className="chevron" size={13} />
      </UnstyledButton>
      <div id="home-saved" hidden={!laterOpen}><SavedSession onOpen={onOpenSaved} /></div>
    </div>}
  </section>;
}

function HomeMockup() {
  const [showProjects, setShowProjects] = useState(() => !matchMedia('(max-width: 680px)').matches);
  const [laterOpen, setLaterOpen] = useState(false);
  const [session, setSession] = useState<'new' | 'saved' | null>(null);
  const title = session === 'new' ? 'New session' : savedTitle;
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
        {showProjects && <ProjectsSidebar onOpenSaved={() => setSession('saved')} />}
        <main className="main-pane">
          {session ? <section className="session-preview" aria-labelledby="session-title">
            <h1 id="session-title">{title}</h1>
            <p>Session preview</p>
            <Button variant="default" onClick={() => setSession(null)}>Back to Home</Button>
          </section> : <EmptyHome laterOpen={laterOpen} onToggleLater={() => setLaterOpen(!laterOpen)} onNew={() => setSession('new')} onOpenSaved={() => setSession('saved')} />}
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
