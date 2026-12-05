import { useState } from "react";
import { createRoot } from "react-dom/client";
import { ActionIcon, Button, MantineProvider, Popover, TextInput, UnstyledButton, createTheme } from "@mantine/core";
import { IconBrowser, IconWorld, IconReload, IconExternalLink, IconX, IconFile, IconGitBranch, IconLayoutSidebar, IconPlus } from "@tabler/icons-react";
import { Agentation } from "agentation";
import "@mantine/core/styles.css";
import "./styles.css";

function PreviewPage() {
  const [count, setCount] = useState(0);
  return <div className="preview-app"><nav><IconLayoutSidebar size={17}/><span className="app-mark">m</span><IconPlus size={18}/></nav><main><div className="date">Samstag, 5. Dezember</div><h2>Guten Morgen, Milán.</h2><div className="app-tabs"><span>Übersicht</span><span>Projekte</span></div><div className="project"><div className="project-heading">Dein Workspace</div><p>Alles bereit für deinen nächsten Schritt.</p><Button variant="light" color="gray" onClick={() => setCount(count + 1)}>Neue Aufgabe{count > 0 ? ` (${count})` : ""}</Button></div></main></div>;
}

function BrowserHeader({ chip }: { chip: boolean }) {
  const [url, setUrl] = useState("http://localhost:5173/");
  const [draft, setDraft] = useState(url);
  const [editing, setEditing] = useState(false);
  const [tab, setTab] = useState("browser");
  const [reload, setReload] = useState(0);
  const [external, setExternal] = useState(false);
  const openEditor = () => { setDraft(url); setEditing(true); };
  let address = "Set URL";
  try { address = new URL(url).host; } catch {}
  return <section className="panel" aria-label={chip ? "URL chip option" : "Globe option"}>
    <div className="panel-header">
      <div className="tabs" role="tablist" aria-label="Side panel">
        {([{ id: "changes", label: "Changes", Icon: IconGitBranch }, { id: "files", label: "Files", Icon: IconFile }, { id: "browser", label: "Browser", Icon: IconBrowser }]).map(({ id, label, Icon }) =>
          <UnstyledButton key={id} role="tab" aria-selected={tab === id} className={tab === id ? "tab selected" : "tab"} onClick={() => setTab(id)}><Icon size={14}/><span>{label}</span></UnstyledButton>)}
      </div>
      {tab === "browser" && <div className="browser-actions">
        <Popover opened={editing} onChange={setEditing} position="bottom-end" width={320} shadow="md" withinPortal>
          <Popover.Target>{chip
            ? <UnstyledButton className="url-chip" aria-label="Edit preview URL" onClick={openEditor}><IconWorld size={14}/><span>{address}</span></UnstyledButton>
            : <ActionIcon variant="subtle" color="gray" size={28} aria-label="Edit preview URL" onClick={openEditor}><IconWorld size={16}/></ActionIcon>}</Popover.Target>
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

function HeaderComparison() {
  return <div className="comparison">
    <article><h1>A <span>Icon only</span></h1><BrowserHeader chip={false}/></article>
    <article><h1>B <span>URL chip</span></h1><BrowserHeader chip/></article>
  </div>;
}
const theme = createTheme({ primaryColor: "gray", defaultRadius: "sm", fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif' });
createRoot(document.getElementById("root")!).render(<MantineProvider theme={theme} forceColorScheme="dark"><HeaderComparison/>{import.meta.env.DEV && <Agentation/>}</MantineProvider>);
