import { useRef, useState } from "react";
import { ActionIcon, Group, Stack, Switch, Textarea, Title, UnstyledButton } from "@mantine/core";
import { IconArrowLeft, IconFile, IconFolder, IconLayoutSidebarRight, IconPlug, IconServer, IconSettings, IconAdjustmentsHorizontal } from "@tabler/icons-react";
import { PluginSection, ServerSection } from "./SettingsSections";

const sections = [
  { id: "preferences", label: "Preferences", icon: IconAdjustmentsHorizontal },
  { id: "plugins", label: "Plugins", icon: IconPlug },
  { id: "server", label: "Server", icon: IconServer },
] as const;
type Section = typeof sections[number]["id"];

function Conversation({ draft, setDraft, panel, togglePanel, openSettings, settingsButton, density }: {
  draft: string; setDraft: (value: string) => void; panel: boolean; togglePanel: () => void;
  openSettings: () => void; settingsButton: React.RefObject<HTMLButtonElement | null>; density: boolean;
}) {
  return <div className="screen">
    <header className="topbar">
      <Group gap={10} wrap="nowrap" className="conversation-name"><IconFolder size={17} /> <span>Pi Chat</span><strong>Review workspace navigation</strong></Group>
      <Group gap={6} wrap="nowrap">
        <ActionIcon variant="subtle" color="gray" aria-label="Toggle Files panel" aria-pressed={panel} onClick={togglePanel}><IconLayoutSidebarRight size={17} /></ActionIcon>
        <ActionIcon ref={settingsButton} variant="subtle" color="gray" aria-label="Open Settings" onClick={openSettings}><IconSettings size={17} /></ActionIcon>
      </Group>
    </header>
    <div className="chat-layout" data-panel-open={panel}>
      <main className="chat-column" data-compact={density}>
        <div className="transcript">
          <p className="user-message">Can you review how the workspace navigation fits together?</p>
          <p>I’ve checked the conversation and Files panel. I’ll look at how Settings fits next.</p>
        </div>
        <div className="composer"><Textarea aria-label="Message draft" autosize minRows={2} maxRows={6} value={draft} onChange={event => setDraft(event.currentTarget.value)} placeholder="Message Pi…" /></div>
      </main>
      {panel && <aside className="files" aria-label="Files panel" data-element="conversation-files-panel">
        <strong>Files</strong>
        {['README.md', 'package.json', 'vite.config.ts'].map(name => <span key={name}><IconFile size={14} />{name}</span>)}
      </aside>}
    </div>
  </div>;
}

export function SettingsWorkspaceMockup({ initialState }: { initialState: string | null }) {
  const disconnected = initialState === "disconnected";
  const [settings, setSettings] = useState(initialState !== "conversation");
  const [section, setSection] = useState<Section>(disconnected ? "server" : "preferences");
  const [draft, setDraft] = useState("Also check the narrow layout before we ship.");
  const [panel, setPanel] = useState(true);
  const [density, setDensity] = useState(false);
  const [sounds, setSounds] = useState(true);
  const [agentation, setAgentation] = useState(false);
  const [chimesEnabled, setChimesEnabled] = useState(true);
  const settingsButton = useRef<HTMLButtonElement>(null);
  const backButton = useRef<HTMLButtonElement>(null);

  function openSettings() {
    setSection("preferences");
    setSettings(true);
    requestAnimationFrame(() => backButton.current?.focus());
  }
  function goBack() {
    setSettings(false);
    requestAnimationFrame(() => settingsButton.current?.focus());
  }

  return <>
    {!settings && <Conversation draft={draft} setDraft={setDraft} panel={panel} togglePanel={() => setPanel(!panel)} openSettings={openSettings} settingsButton={settingsButton} density={density} />}
    <div className="screen" hidden={!settings}>
      <header className="topbar" data-element="settings-workspace-header">
        <Group gap={10} wrap="nowrap">
          <ActionIcon ref={backButton} variant="subtle" color="gray" aria-label="Back to conversation" onClick={goBack}><IconArrowLeft size={18} /></ActionIcon>
          <Title order={1}>Settings</Title>
        </Group>
      </header>
      <div className="settings-layout">
        <div className="settings-sidebar">
          <nav aria-label="Settings sections" data-element="settings-section-navigation">
            {sections.map(({ id, label, icon: Icon }) => <UnstyledButton key={id} className="section-link" aria-current={section === id ? "page" : undefined} onClick={() => setSection(id)}>
              <Icon size={16} stroke={1.7} />{label}
            </UnstyledButton>)}
          </nav>
          <small className="build-version">Pi Chat dev</small>
        </div>
        <main className="settings-content" aria-labelledby="section-title">
          <div className="section-body">
            <Title id="section-title" order={2}>{sections.find(item => item.id === section)?.label}</Title>
            <Stack gap="md" hidden={section !== "preferences"} className="preference-controls" data-element="settings-preference-controls">
              <div className="setting-row"><label htmlFor="compact-transcript">Compact transcript</label><Switch id="compact-transcript" size="sm" checked={density} onChange={event => setDensity(event.currentTarget.checked)} /></div>
              {chimesEnabled && <div className="setting-row"><label htmlFor="notification-sounds">Notification sounds</label><Switch id="notification-sounds" size="sm" checked={sounds} onChange={event => setSounds(event.currentTarget.checked)} /></div>}
              <div className="setting-row"><label htmlFor="agentation-feedback">Agentation UI feedback</label><Switch id="agentation-feedback" size="sm" checked={agentation} onChange={event => setAgentation(event.currentTarget.checked)} /></div>
            </Stack>
            <div hidden={section !== "plugins"}><PluginSection connected={!disconnected} chimesEnabled={chimesEnabled} setChimesEnabled={setChimesEnabled} /></div>
            <div hidden={section !== "server"}><ServerSection disconnected={disconnected} /></div>
          </div>
        </main>
      </div>
    </div>
  </>;
}
