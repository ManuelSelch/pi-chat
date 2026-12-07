import { useEffect, useRef, useState } from "react";
import { ActionIcon, Button, Group, Modal, Stack, Switch, TextInput, UnstyledButton } from "@mantine/core";
import { IconSettings, IconX, IconSearch, IconPlus, IconChevronDown, IconCommand, IconArrowUp, IconMessage, IconArrowLeft } from "@tabler/icons-react";

function PreferenceRow({ label, initial = false }: { label: string; initial?: boolean }) {
  const [checked, setChecked] = useState(initial);
  return <div className="preference-row"><span>{label}</span><Switch aria-label={label} size="xs" checked={checked} onChange={event => setChecked(event.currentTarget.checked)} /></div>;
}

function ServerSection() {
  const fallback = "ws://localhost:3141";
  const [endpoint, setEndpoint] = useState(fallback);
  const [saved, setSaved] = useState(fallback);
  const invalid = !/^wss?:\/\/.+/.test(endpoint);
  return <section className="settings-section">
    <div className="section-heading"><span>Server</span><span className="connection"><i />Connected</span></div>
    <TextInput label="WebSocket endpoint" size="sm" value={endpoint} onChange={event => setEndpoint(event.currentTarget.value)} error={invalid ? "Enter a ws:// or wss:// address" : undefined} />
    {endpoint !== fallback && !invalid && <p className="server-warning">Other hosts require Pi Chat at the same host and port.</p>}
    <Group gap="xs" mt="sm"><Button size="xs" variant="default" disabled={invalid || endpoint === saved} onClick={() => setSaved(endpoint)}>Save and reload</Button><Button size="xs" variant="subtle" disabled={endpoint === fallback} onClick={() => {setEndpoint(fallback);setSaved(fallback);}}>Reset to default</Button></Group>
  </section>;
}

function SettingsContent() {
  return <div className="settings-content">
    <section className="settings-section">
      <div className="section-heading">Preferences</div>
      <PreferenceRow label="Compact transcript" />
      <PreferenceRow label="Notification sounds" initial />
      <PreferenceRow label="Agentation UI feedback" />
    </section>
    <ServerSection />
    <footer className="settings-version" aria-label="Pi Chat version">Pi Chat <span>dev</span></footer>
  </div>;
}

type View = "settings" | "switcher" | "commands";
type Scope = "All" | "Sessions" | "Actions";
const sessions = ["Settings polish", "Plugin development", "Review changes"];

export function SettingsMockup() {
  const initialView = new URLSearchParams(location.search).get("view");
  const [view, setView] = useState<View | null>(initialView === "switcher" ? "switcher" : "settings");
  const [origin, setOrigin] = useState<"switcher" | "commands" | null>(null);
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState<Scope>("All");
  const [active, setActive] = useState(0);
  const [currentSession, setCurrentSession] = useState(sessions[0]);
  const inputRef = useRef<HTMLInputElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);

  function openView(next: View) {
    setOrigin(null);
    setQuery("");
    setActive(0);
    setScope("All");
    setView(next);
  }
  useEffect(() => {
    function shortcuts(event: KeyboardEvent) {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "k") return;
      event.preventDefault();
      if (view === null) launcherRef.current?.focus();
      openView(event.shiftKey ? "commands" : "switcher");
    }
    window.addEventListener("keydown", shortcuts);
    return () => window.removeEventListener("keydown", shortcuts);
  }, [view]);

  const actions = [
    { label: "Settings", context: "Preferences and server", kind: "action" },
    { label: "New session", context: "Start a conversation", kind: "action" },
  ];
  const results = [
    ...(view === "commands" || scope === "Actions" ? [] : sessions.map(label => ({ label, context: "pi-chat", kind: "session" }))),
    ...(scope === "Sessions" && view !== "commands" ? [] : actions),
  ].filter(item => (item.label + " " + item.context).toLowerCase().includes(query.toLowerCase()));

  function choose(label: string) {
    if (label === "Settings") {
      setOrigin(view === "commands" ? "commands" : "switcher");
      setView("settings");
      return;
    }
    setCurrentSession(label === "New session" ? "New session" : label);
    setView(null);
  }
  function goBack() {
    setView(origin);
    setOrigin(null);
  }
  return <div className="workspace">
    <aside className="sidebar">
      <div className="sidebar-top"><strong>Pi Chat</strong><ActionIcon aria-label="New session" variant="subtle"><IconPlus size={17} /></ActionIcon></div>
      <UnstyledButton className="nav-row" ref={launcherRef} onClick={() => openView("switcher")}><IconSearch size={16}/>Quick switcher<kbd>⌘ K</kbd></UnstyledButton>
      <UnstyledButton className="nav-row" onClick={() => openView("commands")}><IconCommand size={16}/>Commands</UnstyledButton>
      <div className="sidebar-label">Sessions</div>
      {sessions.map(name => <UnstyledButton className="nav-row session" data-active={currentSession === name} key={name} onClick={() => setCurrentSession(name)}><IconMessage size={15}/><span>{name}</span></UnstyledButton>)}
      <UnstyledButton className="nav-row settings-entry" onClick={() => openView("settings")}><IconSettings size={16}/>Settings</UnstyledButton>
    </aside>
    <main className="chat"><header><span>{currentSession}</span><span className="muted">pi-chat / fix-settings-versions</span></header>
      <div className="transcript"><div className="user-message">Make Settings feel like part of the workspace.</div><p>Use the same quiet surfaces, compact rows and restrained borders as navigation.</p></div>
      <div className="composer"><span>Message</span><div><span className="muted">Claude Sonnet <IconChevronDown size={12}/></span><ActionIcon aria-label="Send message" variant="default"><IconArrowUp size={16}/></ActionIcon></div></div>
    </main>
    <Modal opened={view !== null} onClose={() => setView(null)} withCloseButton={false} padding={0} size="lg" title={view === "settings" ? "Settings" : view === "commands" ? "Commands" : "Quick switcher"} styles={{ title: { display: "none" }, header: { display: "none" } }} overlayProps={{backgroundOpacity: .3, blur: 0}} transitionProps={{ duration: 0 }} classNames={{content:"workspace-dialog",body:"dialog-body"}}>
      <div hidden={view !== "settings"}>
        <div className="dialog-heading">
          {origin ? <ActionIcon aria-label={origin === "commands" ? "Back to commands" : "Back to quick switcher"} variant="subtle" onClick={goBack}><IconArrowLeft size={17}/></ActionIcon> : <IconSettings size={17}/>}
          <span>Settings</span>
          <ActionIcon data-autofocus aria-label="Close settings" variant="subtle" onClick={() => setView(null)}><IconX size={17}/></ActionIcon>
        </div>
        <SettingsContent />
      </div>
      {view !== "settings" && <div className="switcher-content">
        <div className="search-heading">
          <TextInput key={view} ref={inputRef} data-autofocus aria-label={view === "commands" ? "Search commands" : "Search sessions and actions"} placeholder={view === "commands" ? "Search commands…" : "Search sessions and actions…"} variant="unstyled" leftSection={<IconSearch size={17}/>} value={query} onChange={event => {setQuery(event.currentTarget.value);setActive(0);}} onKeyDown={event => {
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              setActive(index => results.length ? (index + (event.key === "ArrowDown" ? 1 : -1) + results.length) % results.length : 0);
            }
            if (event.key === "Enter" && results[active]) { event.preventDefault();choose(results[active].label); }
          }} />
          <ActionIcon aria-label="Close quick switcher" variant="subtle" onClick={() => setView(null)}><IconX size={17}/></ActionIcon>
        </div>
        {view === "switcher" && <Group gap={4} px={10} py={6} aria-label="Search scopes">{(["All", "Sessions", "Actions"] as const).map(item => <UnstyledButton className="scope" key={item} aria-pressed={scope === item} onClick={() => {setScope(item);setActive(0);inputRef.current?.focus();}}>{item}</UnstyledButton>)}</Group>}
        <Stack gap={2} className="palette-results" aria-label="Search results">
          {results.map((item, index) => <UnstyledButton className="palette-row" data-active={active === index} key={item.label} onMouseMove={() => setActive(index)} onClick={() => choose(item.label)}>
            {item.label === "Settings" ? <IconSettings size={17}/> : item.kind === "session" ? <IconMessage size={17}/> : <IconPlus size={17}/>}
            <span className="result-label"><span>{item.label}</span><small>{item.context}</small></span>
            {active === index && <span className="result-key" aria-hidden="true">↵</span>}
          </UnstyledButton>)}
          {!results.length && <div className="no-results">No results</div>}
        </Stack>
      </div>}
    </Modal>
  </div>;
}
