import { ActionIcon, Badge, Button, Code, Group, Modal, Stack, Switch, Text, TextInput, Title, UnstyledButton } from "@mantine/core";
import { IconAdjustmentsHorizontal, IconArrowLeft, IconEye, IconPlug, IconRefresh, IconServer, IconSettings } from "@tabler/icons-react";
import { useState } from "react";
import type { FormEvent } from "react";

const sections = [
  ["Preferences", IconAdjustmentsHorizontal],
  ["Agent access", IconEye],
  ["Plugins", IconPlug],
  ["Server", IconServer],
] as const;

const plugins = [
  { id: "file-viewer", name: "File viewer", description: "Browse files and add review comments" },
  { id: "kaneo", name: "Kaneo", description: "View and update Kaneo tasks", settings: true },
  { id: "terminal", name: "Terminal", description: "Open a terminal in the workspace" },
];

export function ServerSettingsMockup({ scenario }: { scenario: string | null }) {
  const external = scenario === "external";
  const [section, setSection] = useState<"Plugins" | "Server">("Plugins");
  const [savedUrl, setSavedUrl] = useState(scenario === "saved" ? "https://kaneo.example.test" : "");
  const [dialog, setDialog] = useState<"configure" | "remove" | null>(null);
  const [draftUrl, setDraftUrl] = useState("");
  const [hasSampleKey, setHasSampleKey] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  function configure() {
    setDraftUrl(savedUrl);
    setHasSampleKey(false);
    setError("");
    setDialog("configure");
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    let url: URL | undefined;
    try { url = new URL(draftUrl.trim()); } catch { /* Shown as a URL field error. */ }
    if (!url || !["https:", "http:"].includes(url.protocol) || url.username || url.password || /[?#]/.test(draftUrl)) {
      setError("Enter an HTTP(S) URL without credentials, a query, or a fragment.");
      return;
    }
    const normalized = url.href.replace(/\/+$/, "");
    if (normalized !== savedUrl && !hasSampleKey) return;
    if (normalized !== savedUrl || hasSampleKey) {
      setSavedUrl(normalized);
      setPending(true);
    }
    setDialog(null);
  }

  return <>
    <header className="settings-header"><IconArrowLeft size={18} aria-hidden="true" /><Title order={1} size="sm">Settings</Title></header>
    <div className="settings-layout">
      <aside className="settings-sidebar">
        <nav aria-label="Settings sections">{sections.map(([label, Icon]) =>
          label === "Plugins" || label === "Server"
            ? <UnstyledButton key={label} aria-current={label === section ? "page" : undefined} onClick={() => setSection(label)}><Icon size={14} aria-hidden="true" />{label}</UnstyledButton>
            : <span key={label}><Icon size={14} aria-hidden="true" />{label}</span>)}</nav>
        <Text size="xs" c="dimmed" className="version">dev</Text>
      </aside>
      <main className="settings-main">
        <div className="settings-content">
          <Title order={2} size="h3" mb="lg">{section}</Title>
          {section === "Plugins" ? <section aria-labelledby="installed-title" data-element="installed-plugins">
            <Title id="installed-title" order={3} size="sm" mb="xs">Installed plugins</Title>
            {plugins.map(plugin => <div key={plugin.id} className="plugin-row" role="group" aria-label={plugin.name + " plugin"}>
              <Group gap={12} wrap="nowrap" align="flex-start">
                <div className="plugin-info">
                  <Group gap={8}>
                    <Text size="sm" fw={500}>{plugin.name}</Text>
                    {plugin.settings && !external && (pending || savedUrl) && <Badge size="xs" variant="light" color={pending ? "yellow" : "blue"} tt="none">
                      {pending ? "Restart required" : "Key saved"}
                    </Badge>}
                  </Group>
                  <Text size="xs" c="dimmed" mt={3}>{plugin.description}</Text>
                  {plugin.settings && pending && <Text size="xs" mt={5} role="status">To apply changes, choose <strong>Pi → Restart Server</strong>.</Text>}
                  {plugin.settings && external && <Text id="kaneo-owner" size="xs" c="dimmed" mt={5}>Settings are managed by the server’s original launcher.</Text>}
                </div>
                <Group gap={6} wrap="nowrap">
                  {plugin.settings && <ActionIcon size="sm" variant="subtle" color="gray" aria-label={"Configure " + plugin.name} disabled={external}
                    aria-describedby={external ? "kaneo-owner" : undefined} data-element="configure-plugin" onClick={configure}><IconSettings size={16} /></ActionIcon>}
                  <ActionIcon size="sm" variant="subtle" color="gray" aria-label={"Reload " + plugin.name} disabled><IconRefresh size={16} /></ActionIcon>
                  <Switch size="sm" aria-label={"Enable " + plugin.name} checked disabled />
                </Group>
              </Group>
            </div>)}
          </section> : external ? <Text size="sm" c="dimmed">External server connected. Logs are managed by its original launcher.</Text> :
            <Stack gap="sm" data-element="managed-server-settings">
              <Text size="sm" c="dimmed">Local server running</Text>
              <Text size="sm" fw={600}>Server logs</Text>
              <Code block aria-label="Server logs">Pi Chat listening on http://127.0.0.1:8788</Code>
            </Stack>}
        </div>
      </main>
    </div>
    <Modal opened={dialog === "configure"} onClose={() => setDialog(null)} title="Kaneo settings" centered>
      <form onSubmit={save} data-element="native-kaneo-settings-sheet">
        <Stack gap="sm">
          <TextInput label="Server URL" placeholder="https://kaneo.example.test" value={draftUrl} required error={error}
            onChange={event => { setDraftUrl(event.currentTarget.value); setError(""); }} />
          <TextInput type="password" label="API key" placeholder={savedUrl ? "Saved key is not shown" : "Use the sample key below"}
            readOnly value={hasSampleKey ? "mockup-sample-key" : ""} description="Stored in macOS Keychain in the native app." />
          <Button size="xs" variant="subtle" onClick={() => setHasSampleKey(true)} disabled={hasSampleKey}>Use sample key</Button>
          {savedUrl && draftUrl.trim().replace(/\/+$/, "") !== savedUrl && <Text size="xs" c="dimmed">Changing the URL requires entering a key again.</Text>}
          <Group justify={savedUrl ? "space-between" : "flex-end"}>
            {savedUrl && <Button size="xs" variant="subtle" color="red" onClick={() => setDialog("remove")}>Remove configuration</Button>}
            <Group gap="xs">
              <Button size="xs" variant="default" onClick={() => setDialog(null)}>Cancel</Button>
              <Button size="xs" type="submit" disabled={!draftUrl.trim() || (!hasSampleKey && draftUrl.trim().replace(/\/+$/, "") !== savedUrl)}>Save</Button>
            </Group>
          </Group>
        </Stack>
      </form>
    </Modal>
    <Modal opened={dialog === "remove"} onClose={() => setDialog(null)} title="Remove Kaneo configuration?" centered>
      <Stack gap="sm" data-element="remove-kaneo-confirmation">
        <Text size="sm">This removes the saved URL and Keychain entry. The running server keeps its current settings until restart.</Text>
        <Group justify="flex-end">
          <Button size="xs" variant="default" onClick={() => setDialog(null)}>Cancel</Button>
          <Button size="xs" color="red" onClick={() => { setSavedUrl(""); setPending(true); setDialog(null); }}>Remove configuration</Button>
        </Group>
      </Stack>
    </Modal>
  </>;
}
