import { useState } from "react";
import { createRoot } from "react-dom/client";
import { ActionIcon, Button, MantineProvider, Popover, TextInput, UnstyledButton, createTheme } from "@mantine/core";
import { IconBrowser, IconWorld, IconReload, IconExternalLink, IconX, IconFile, IconGitBranch, IconLayoutSidebar, IconPlus, IconLayoutSidebarRight, IconArrowsMaximize, IconArrowsMinimize, IconClockPause, IconArchive, IconChevronRight, IconChevronDown, IconArrowUp } from "@tabler/icons-react";
import { Agentation } from "agentation";
import "@mantine/core/styles.css";
import "./styles.css";

function PreviewPage() {
  const [count, setCount] = useState(0);
  return <div className="preview-app"><main><div className="date">Samstag, 5. Dezember</div><h2>Guten Morgen, Milán.</h2><div className="app-tabs"><span>Übersicht</span><span>Projekte</span></div><div className="project"><div className="project-heading">Dein Workspace</div><p>Alles bereit für deinen nächsten Schritt.</p><Button variant="light" color="gray" onClick={() => setCount(count + 1)}>Neue Aufgabe{count > 0 ? ` (${count})` : ""}</Button></div></main></div>;
}

function BrowserHeader() {
  const [url, setUrl] = useState("http://localhost:5173/");
  const [draft, setDraft] = useState(url);
  const [editing, setEditing] = useState(false);
  const [tab, setTab] = useState("browser");
  const [reload, setReload] = useState(0);
  const [external, setExternal] = useState(false);
  const openEditor = () => { setDraft(url); setEditing(true); };
  return <section className="panel" aria-label="Side panel">
    <div className="panel-header">
      <div className="tabs" role="tablist" aria-label="Side panel">
        {([{ id: "changes", label: "Changes", Icon: IconGitBranch }, { id: "files", label: "Files", Icon: IconFile }, { id: "browser", label: "Browser", Icon: IconBrowser }]).map(({ id, label, Icon }) =>
          <UnstyledButton key={id} role="tab" aria-selected={tab === id} className={tab === id ? "tab selected" : "tab"} onClick={() => setTab(id)}><Icon size={14}/><span>{label}</span></UnstyledButton>)}
      </div>
      {tab === "browser" && <div className="browser-actions">
        <Popover opened={editing} onChange={setEditing} position="bottom-end" width={320} shadow="md" withinPortal>
          <Popover.Target><ActionIcon variant="subtle" color="gray" size={28} aria-label="Edit preview URL" onClick={openEditor}><IconWorld size={16}/></ActionIcon></Popover.Target>
          <Popover.Dropdown className="address-popover">
            <form onSubmit={event => { event.preventDefault(); if (!/^https?:\/\//i.test(draft)) return; setUrl(draft); setEditing(false); setReload(reload + 1); setExternal(false); }}>
              <TextInput autoFocus aria-label="Preview URL" placeholder="http://localhost:5173/" value={draft} onChange={event => setDraft(event.currentTarget.value)} onFocus={event => event.currentTarget.select()} onKeyDown={event => { if (event.key === "Escape") setEditing(false); }} error={draft && !/^https?:\/\//i.test(draft) ? "Use an HTTP or HTTPS URL" : undefined} size="xs"/>
            </form>
          </Popover.Dropdown>
        </Popover>
        <ActionIcon variant="subtle" color="gray" size={28} aria-label="Reload preview" disabled={!url} onClick={() => { setReload(reload + 1); setExternal(false); }}><IconReload size={15}/></ActionIcon>
        <ActionIcon variant="subtle" color="gray" size={28} aria-label="Open externally (simulated)" disabled={!url} onClick={() => setExternal(true)}><IconExternalLink size={15}/></ActionIcon>
        <ActionIcon variant="subtle" color="gray" size={28} aria-label="Clear preview" disabled={!url} onClick={() => { setUrl(""); setExternal(false); }}><IconX size={15}/></ActionIcon>
      </div>}
    </div>
    {tab !== "browser" ? <div className="empty-panel">{tab === "changes" ? "No changes" : "No files"}</div> : url ? <><PreviewPage key={reload}/>{external && <div role="status" className="simulation-status">External open simulated</div>}</> : <div className="empty-panel"><IconBrowser size={28}/><Button variant="subtle" color="gray" onClick={openEditor}>Enter a URL</Button></div>}
  </section>;
}

function WorkspaceMockup() {
  const [opened, setOpened] = useState(true);
  const [expanded, setExpanded] = useState(false);
  const [sessions, setSessions] = useState(false);
  return <div className="workspace">
    <header className="workspace-header">
      <ActionIcon variant="subtle" color="gray" aria-label="Sessions" onClick={() => setSessions(!sessions)}><IconLayoutSidebar size={18}/></ActionIcon>
      <div className="breadcrumb"><span>pi-chat</span><IconChevronRight size={12}/><span>feat/browser</span></div>
      <div className="ready"><i/>Ready</div>
      <div className="session-actions">
        <ActionIcon size="sm" variant="subtle" color="gray" aria-label="Move current session to Later (simulated)"><IconClockPause size={17}/></ActionIcon>
        <ActionIcon size="sm" variant="subtle" color="gray" aria-label="Archive current session (simulated)"><IconArchive size={17}/></ActionIcon>
        <ActionIcon size="sm" variant="subtle" color="gray" aria-label="Close current session view (simulated)"><IconX size={17}/></ActionIcon>
      </div>
      <ActionIcon variant="subtle" color="gray" aria-label="New session (simulated)"><IconPlus size={19}/></ActionIcon>
      <div className="layout-actions">
        {opened && <ActionIcon variant="subtle" color="gray" aria-label={expanded ? "Restore split view" : "Expand side panel"} onClick={() => setExpanded(!expanded)}>{expanded ? <IconArrowsMinimize size={18}/> : <IconArrowsMaximize size={18}/>}</ActionIcon>}
        {!expanded && <ActionIcon variant={opened ? "light" : "subtle"} color="gray" aria-label="Toggle side panel" onClick={() => setOpened(!opened)}><IconLayoutSidebarRight size={18}/></ActionIcon>}
      </div>
    </header>
    <div className="workspace-body" data-expanded={expanded} data-opened={opened}>
      {sessions && <aside className="session-list"><div className="session-section">Now</div><div className="session-current"><span>pi-chat</span><strong>feat/browser</strong><small>Ready</small></div><div className="session-section">Later</div></aside>}
      <div className="chat-column">
        <div className="transcript"><div className="user-message">Make the browser header smaller. I usually open a preview link and rarely change the URL.</div><div className="assistant-message">I’ll keep the preview front and center, with address editing behind the globe icon.</div><div className="tool-line"><IconChevronRight size={12}/> Read 3 files</div><div className="assistant-message">The mockup preview is running.</div></div>
        <div className="composer-area"><div className="preview-widget"><div><IconChevronDown size={12}/>Preview</div><div className="preview-link"><span>Frontend</span><IconExternalLink size={12}/><ActionIcon size="xs" variant="subtle" color="gray" aria-label="Open preview in Browser" onClick={() => setOpened(true)}><IconBrowser size={14}/></ActionIcon></div></div><div className="composer"><textarea aria-label="Message" placeholder="Message Pi…"/><div><span>Claude Sonnet 4.6</span><span>Thinking: medium</span><ActionIcon variant="light" color="gray" size="sm" aria-label="Send message (simulated)"><IconArrowUp size={15}/></ActionIcon></div></div><div className="workspace-path">~/.worktrees/pi-chat/feat-browser</div></div>
      </div>
      {opened && <BrowserHeader/>}
    </div>
  </div>;
}
const theme = createTheme({ primaryColor: "gray", defaultRadius: "sm", fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif' });
createRoot(document.getElementById("root")!).render(<MantineProvider theme={theme} forceColorScheme="dark"><WorkspaceMockup/>{import.meta.env.DEV && <Agentation/>}</MantineProvider>);
