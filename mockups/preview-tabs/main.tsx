import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { ActionIcon, Button, MantineProvider, Menu, Modal, TextInput, UnstyledButton, createTheme } from "@mantine/core";
import { IconArchive, IconArrowUp, IconArrowsMaximize, IconArrowsMinimize, IconBrowser, IconChevronRight, IconClockPause, IconDots, IconExternalLink, IconFile, IconGitBranch, IconLayoutSidebar, IconLayoutSidebarRight, IconPlayerStop, IconPlus, IconReload, IconWorld, IconX } from "@tabler/icons-react";
import { Agentation } from "agentation";
import { seedAgentationSettings } from "../dev-toolbar/agentation-settings";
import "@mantine/core/styles.css";
import "./styles.css";
import "../dev-toolbar/embed.css";

type Preview = { id: string; name: string; url: string; revision: number; manual?: true };
const examples: Preview[] = [
  { id: "overview", name: "Overview", url: "http://localhost:5173/overview", revision: 0 },
  { id: "compact", name: "Compact", url: "http://localhost:5174/compact", revision: 0 },
  { id: "activity", name: "Activity", url: "http://localhost:5175/activity", revision: 0 },
];
const panels = [{ name: "Changes", Icon: IconGitBranch }, { name: "Files", Icon: IconFile }];

function SamplePage({ preview }: { preview: Preview }) {
  const [tasks, setTasks] = useState(0);
  return <section className="sample" data-compact={preview.id === "compact"} data-element="Interactive mock preview">
    <div className="sample-label">Workspace / {preview.name}</div>
    <h1>{preview.id === "activity" ? "Recent activity" : "Project dashboard"}</h1>
    <div className="sample-card">
      <strong>{preview.id === "activity" ? "Incoming work" : "Launch checklist"}</strong>
      <p>{tasks} {tasks === 1 ? "task" : "tasks"} added</p>
      <Button color="dark" variant="light" size="compact-sm" onClick={() => setTasks(n => n + 1)}>Add task</Button>
    </div>
  </section>;
}

function UrlEditor({ initialUrl, onSave, onClose }: { initialUrl: string; onSave(url: string): void; onClose(): void }) {
  const [draft, setDraft] = useState(initialUrl);
  const [error, setError] = useState(false);
  return <Modal opened onClose={onClose} title={initialUrl ? "Edit preview URL" : "Open URL"} size="sm">
    <form className="url-form" onSubmit={event => {
      event.preventDefault();
      try {
        const url = new URL(draft);
        if (!["http:", "https:"].includes(url.protocol)) throw new Error();
        onSave(url.href);
      } catch { setError(true); }
    }}>
      <TextInput data-autofocus aria-label="Preview URL" placeholder="http://localhost:5173/" size="xs" value={draft}
        onFocus={event => event.currentTarget.select()} onChange={event => { setDraft(event.currentTarget.value); setError(false); }}
        error={error ? "Enter an HTTP or HTTPS URL" : undefined}/>
      <Button variant="light" type="submit" size="xs">{initialUrl ? "Save" : "Open"}</Button>
    </form>
  </Modal>;
}

function AddPreview({ available, onOpen, onOpenUrl }: { available: Preview[]; onOpen(item: Preview): void; onOpenUrl(): void }) {
  return <Menu position="bottom-start" width={195} classNames={{ dropdown: "panel-menu" }}>
    <Menu.Target><ActionIcon aria-label="Add tab" data-element="Add tab menu" variant="subtle" size={28}><IconPlus size={16}/></ActionIcon></Menu.Target>
    <Menu.Dropdown>
      {available.length > 0 && <>
        <Menu.Label>Available previews</Menu.Label>
        {available.map(item => <Menu.Item key={item.id} leftSection={<IconBrowser size={15}/>} onClick={() => onOpen(item)}>{item.name}</Menu.Item>)}
        <Menu.Divider/>
      </>}
      <Menu.Item leftSection={<IconWorld size={15}/>} onClick={onOpenUrl}>Open URL…</Menu.Item>
    </Menu.Dropdown>
  </Menu>;
}

function PreviewActions({ preview, onReload, onEdit, onRemove }: { preview: Preview; onReload(): void; onEdit(): void; onRemove(): void }) {
  return <Menu position="bottom-end" width={190} classNames={{ dropdown: "panel-menu" }}>
    <Menu.Target><ActionIcon aria-label={`${preview.name} preview actions`} data-element="Selected preview actions" variant="subtle" size={28}><IconDots size={17}/></ActionIcon></Menu.Target>
    <Menu.Dropdown>
      <Menu.Item leftSection={<IconReload size={15}/>} onClick={onReload}>Reload</Menu.Item>
      {preview.manual && <Menu.Item leftSection={<IconWorld size={15}/>} onClick={onEdit}>Edit URL…</Menu.Item>}
      <Menu.Item component="a" href={preview.url} target="_blank" rel="noreferrer" leftSection={<IconExternalLink size={15}/>}>Open externally</Menu.Item>
      <Menu.Divider/>
      <Menu.Item color="red" leftSection={preview.manual ? <IconX size={15}/> : <IconPlayerStop size={15}/>} onClick={onRemove}>{preview.manual ? "Remove preview" : "Stop preview"}</Menu.Item>
    </Menu.Dropdown>
  </Menu>;
}

function PreviewTabs({ items, selected, onSelect, onClose }: {
  items: Preview[]; selected: string | null; onSelect(id: string): void; onClose(id: string): void;
}) {
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    strip.current?.querySelector('[data-selected="true"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [selected]);
  return <div ref={strip} className="preview-tabs" role="group" aria-label="Open previews" data-element="Top-level preview tabs">
    {items.map(item => <div key={item.id} className="preview-tab" data-selected={selected === item.id}>
      <UnstyledButton className="preview-select" aria-pressed={selected === item.id} onClick={() => onSelect(item.id)}>{item.name}</UnstyledButton>
      <ActionIcon size={20} variant="subtle" color="gray" aria-label={`Close ${item.name} preview`} onClick={() => onClose(item.id)}><IconX size={12}/></ActionIcon>
    </div>)}
  </div>;
}

function Workspace() {
  const startsEmpty = new URLSearchParams(location.search).get("state") === "empty";
  const [previews, setPreviews] = useState<Preview[]>(startsEmpty ? [] : examples);
  const [openIds, setOpenIds] = useState<string[]>(startsEmpty ? [] : ["overview", "compact"]);
  const [selected, setSelected] = useState<string | null>(startsEmpty ? null : "overview");
  const [tab, setTab] = useState(startsEmpty ? "empty" : "preview");
  const [editId, setEditId] = useState<string | null>(null);
  const [showUrl, setShowUrl] = useState(false);
  const [opened, setOpened] = useState(true);
  const [expanded, setExpanded] = useState(false);
  const [sessions, setSessions] = useState(false);
  const items = openIds.flatMap(id => previews.filter(item => item.id === id));
  const available = previews.filter(item => !openIds.includes(item.id));
  const active = tab === "preview" ? items.find(item => item.id === selected) : undefined;
  const show = (preview: Preview) => {
    setOpenIds(current => current.includes(preview.id) ? current : [...current, preview.id]);
    setSelected(preview.id); setOpened(true); setTab("preview");
  };
  const close = (id: string) => {
    const index = openIds.indexOf(id);
    const remaining = openIds.filter(openId => openId !== id);
    setOpenIds(remaining);
    if (selected === id) {
      const next = remaining[index] ?? remaining[index - 1];
      setSelected(next ?? null);
      if (!next && tab === "preview") setTab("empty");
    }
  };
  const remove = (id: string) => {
    setPreviews(current => current.filter(item => item.id !== id));
    close(id);
  };
  const update = (id: string, url?: string) => setPreviews(current => current.map(item => item.id === id
    ? { ...item, url: url ?? item.url, revision: item.revision + 1 } : item));
  const saveUrl = (url: string) => {
    if (editId) update(editId, url);
    else {
      const match = previews.find(item => item.url === url);
      const preview = match ?? { id: crypto.randomUUID(), name: new URL(url).host, url, revision: 0, manual: true as const };
      if (!match) setPreviews(current => [...current, preview]);
      show(preview);
    }
    setShowUrl(false);
  };

  return <div className="workspace">
    <header className="workspace-header">
      <ActionIcon variant="subtle" color="gray" aria-label="Sessions" onClick={() => setSessions(!sessions)}><IconLayoutSidebar size={18}/></ActionIcon>
      <div className="breadcrumb"><span>pi-chat</span><IconChevronRight size={12}/><span>feat/preview-tabs</span></div>
      <div className="ready"><i/>Ready</div>
      <div className="session-actions">
        <ActionIcon variant="subtle" color="gray" aria-label="Move session to Later (simulated)"><IconClockPause size={17}/></ActionIcon>
        <ActionIcon variant="subtle" color="gray" aria-label="Archive session (simulated)"><IconArchive size={17}/></ActionIcon>
        <ActionIcon variant="subtle" color="gray" aria-label="Close session (simulated)"><IconX size={17}/></ActionIcon>
        <ActionIcon variant="subtle" color="gray" aria-label="New session (simulated)"><IconPlus size={17}/></ActionIcon>
      </div>
      <div className="layout-actions">
        {opened && <ActionIcon variant="subtle" color="gray" aria-label={expanded ? "Restore split view" : "Expand side panel"} onClick={() => setExpanded(!expanded)}>{expanded ? <IconArrowsMinimize size={17}/> : <IconArrowsMaximize size={17}/>}</ActionIcon>}
        {!expanded && <ActionIcon variant={opened ? "light" : "subtle"} color="gray" aria-label="Toggle side panel" onClick={() => setOpened(!opened)}><IconLayoutSidebarRight size={17}/></ActionIcon>}
      </div>
    </header>
    <div className="workspace-body" data-expanded={expanded} data-opened={opened}>
      {sessions && <aside className="session-list">Now<strong>pi-chat / feat/preview-tabs</strong></aside>}
      <div className="chat-column">
        <div className="transcript">
          <div className="user-message">Open the Overview and Compact mockups so I can switch between them in Pi Chat.</div>
          <div className="assistant-message">{startsEmpty ? "No previews are running." : "Overview and Compact are open. Activity is available from the + menu."}</div>
        </div>
        <div className="composer-area">
          <div className="composer"><textarea aria-label="Message" placeholder="Message Pi…"/><div><span>Claude Sonnet 4.6</span><span>Thinking: medium</span><ActionIcon variant="light" color="gray" size="sm" aria-label="Send message (simulated)"><IconArrowUp size={15}/></ActionIcon></div></div>
          <div className="workspace-path">~/.worktrees/pi-chat/feat-preview-tabs</div>
        </div>
      </div>
      <section hidden={!opened} className="panel" aria-label="Side panel">
        <div className="panel-header">
          <div className="tabs" role="group" aria-label="Side panel views">
            {panels.map(({ name, Icon }) => <UnstyledButton className="tab" aria-pressed={tab === name} key={name} onClick={() => setTab(name)}><Icon size={14}/>{name}</UnstyledButton>)}
            {items.length > 0 && <PreviewTabs items={items} selected={tab === "preview" ? selected : null} onSelect={id => { setSelected(id); setTab("preview"); }} onClose={close}/>}
          </div>
          <AddPreview available={available} onOpen={show} onOpenUrl={() => { setEditId(null); setShowUrl(true); }}/>
          {active && <div className="browser-actions"><PreviewActions key={active.id} preview={active}
            onReload={() => update(active.id)} onEdit={() => { setEditId(active.id); setShowUrl(true); }} onRemove={() => remove(active.id)}/></div>}
        </div>
        {items.map(item => <div className="preview-content" key={item.id} hidden={tab !== "preview" || item.id !== selected}><SamplePage key={item.revision} preview={item}/></div>)}
        {tab === "empty" && <div className="empty-panel">No open previews</div>}
        {(tab === "Files" || tab === "Changes") && <div className="empty-panel">No {tab.toLowerCase()}</div>}
      </section>
    </div>
    {showUrl && <UrlEditor initialUrl={previews.find(item => item.id === editId)?.url ?? ""} onSave={saveUrl} onClose={() => setShowUrl(false)}/>}
  </div>;
}

const theme = createTheme({ primaryColor: "gray", defaultRadius: "sm", fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif' });
if (new URLSearchParams(location.search).get("embed") === "1") document.body.dataset.devPreview = "true";
if (import.meta.env.DEV) seedAgentationSettings();
createRoot(document.getElementById("root")!).render(<MantineProvider theme={theme} forceColorScheme="dark">
  <Workspace/>{import.meta.env.DEV && <Agentation className="mockup-annotation-toolbar"/>}
</MantineProvider>);
