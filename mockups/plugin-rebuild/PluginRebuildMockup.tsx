import { useState } from "react";
import { ActionIcon, Button, Group, Modal, Stack, Switch, Text, TextInput } from "@mantine/core";
import { IconFolderSearch, IconRefresh, IconSettings, IconX } from "@tabler/icons-react";

type Plugin = { id: string; name: string; description: string; enabled: boolean; host: boolean };
const bundled: Plugin[] = [
  { id: "folder-opening", name: "Folder Opening", description: "Server folder browsing and session folder picker", enabled: true, host: true },
  { id: "chimes", name: "Chimes", description: "Browser chimes and settings feature-toggle contribution", enabled: true, host: false },
  { id: "diff-viewer", name: "Diff Viewer", description: "Read-only Git comparisons and continuous unified diff viewer", enabled: true, host: true },
  { id: "file-viewer", name: "File Viewer", description: "Read-only project files and inline comments", enabled: true, host: true },
  { id: "browser", name: "Browser", description: "Session-scoped iframe previews in the plugin side panel", enabled: true, host: false },
  { id: "attachments", name: "Attachments", description: "Screenshot attachments for the Pi Chat composer", enabled: true, host: true },
  { id: "file-opening", name: "File Opening", description: "Server-local file opening and browser file-link actions", enabled: true, host: true },
  { id: "terminal", name: "Terminal", description: "Interactive session terminals for the Pi Chat side panel", enabled: false, host: true },
  { id: "token-usage", name: "Token Usage", description: "Token and cost usage charts from local Pi sessions", enabled: true, host: true },
  { id: "worktrees", name: "Worktrees", description: "Optional Git worktree sessions: create and move", enabled: true, host: true },
  { id: "kaneo", name: "Kaneo", description: "Read-only Kaneo project tasks", enabled: true, host: true },
];
const local: Plugin = { id: "build-notes", name: "Build notes", description: "Read build summaries", enabled: false, host: true };

export function PluginRebuildMockup({ state }: { state: string | null }) {
  const [opened, setOpened] = useState(true);
  const [plugins, setPlugins] = useState(bundled);
  const [target, setTarget] = useState<{ plugin: Plugin; action: "reload" | "disable" } | null>(null);
  const [scanning, setScanning] = useState(false);
  const [notice, setNotice] = useState<{ text: string; error?: boolean }>();


  const [building, setBuilding] = useState<Plugin>();
  const busy = scanning || !!building;
  const canBuild = (plugin: Plugin) => plugin.host && plugin.id !== "file-opening";

  function scan() {
    setScanning(true);
    setNotice(undefined);
    window.setTimeout(() => {
      setScanning(false);
      if (state === "scan-error") {
        setNotice({ text: "Could not rescan plugins: duplicate plugin ID folder-opening.", error: true });
        return;
      }
      const found = plugins.some(plugin => plugin.id === local.id);
      if (!found) setPlugins(current => [local, ...current]);
    }, 350);
  }

  function toggle(plugin: Plugin) {
    setPlugins(current => current.map(item => item.id === plugin.id ? { ...item, enabled: !item.enabled } : item));
  }

  function reload(plugin: Plugin) {
    const failed = state === "reload-error" && plugin.id === local.id;
    setNotice(failed
      ? { text: "Could not load the new build. Build notes is still running its previous build.", error: true }
      : { text: `${plugin.name} reloaded.` });
  }

  function rebuild() {
    if (!target || busy) return;
    const plugin = target.plugin;
    setTarget(null);
    setNotice(undefined);
    setBuilding(plugin);
    window.setTimeout(() => {
      setBuilding(undefined);
      setNotice(state === "build-error"
        ? { text: `Could not rebuild ${plugin.name}. The previous build is still running. Check the server logs.`, error: true }
        : { text: `${plugin.name} rebuilt and reloaded.` });
    }, 1400);
  }

  function confirm() {
    if (!target) return;
    if (target.action === "reload") reload(target.plugin);
    else toggle(target.plugin);
    setTarget(null);
  }

  return <>
    <header className="workspace-bar"><Text fw={600}>Pi Chat</Text>
      <ActionIcon aria-label="Open Settings" onClick={() => setOpened(true)} variant="subtle" color="gray"><IconSettings size={19}/></ActionIcon>
    </header>
    <main className="conversation"><Text size="sm" c="dimmed">Running session</Text><Text mt={8}>Reviewing the build output…</Text></main>
    <Modal opened={opened} onClose={() => setOpened(false)} title="Settings" size="lg" padding={0} withCloseButton={false}
      overlayProps={{ backgroundOpacity: 0.3 }} classNames={{ content: "workspace-modal", body: "workspace-modal-body" }}
      styles={{ header: { display: "none" } }}>
      <Group className="workspace-modal-header" gap="xs" wrap="nowrap">
        <IconSettings size={17}/>
        <Text size="sm" fw={500} flex={1}>Settings</Text>
        <ActionIcon data-autofocus aria-label="Close settings" variant="subtle" color="gray" onClick={() => setOpened(false)}><IconX size={17}/></ActionIcon>
      </Group>
      <div className="settings-content">
        <section className="settings-section" aria-label="Preferences">
          <Text size="xs" c="dimmed" mb="xs">Preferences</Text>
          <Stack gap="sm" className="preferences">
            <Switch size="sm" label="Compact transcript" defaultChecked/>
            {plugins.some(plugin => plugin.id === "chimes" && plugin.enabled) && <Switch size="sm" label="Chime when a run finishes or needs an answer" defaultChecked/>}
            <Switch size="sm" label="Agentation UI feedback"/>
          </Stack>
        </section>
        <section className="settings-section" aria-label="Plugins" data-element="Plugins section">
        <Group justify="space-between" mb="xs">
          <Text size="xs" c="dimmed">Plugins</Text>
          <ActionIcon data-element="Rescan plugins" aria-label="Rescan plugins" size="sm" variant="subtle" color="gray" loading={scanning} disabled={busy} onClick={scan}><IconFolderSearch size={16}/></ActionIcon>
        </Group>
        {building && <Text size="xs" mt="xs" c="dimmed" role="status">Rebuilding {building.name}…</Text>}
        {notice && <Text size="xs" mt="xs" c={notice.error ? "red" : "dimmed"} role={notice.error ? "alert" : "status"}>{notice.text}</Text>}
        {plugins.map(plugin => <article key={plugin.id} className="plugin-row" data-element={`${plugin.name} plugin`}>
          <Group gap={12} wrap="nowrap" align="flex-start">
            <div className="plugin-info">
              <Text size="sm" fw={500}>{plugin.name}</Text>
              <Text size="xs" c="dimmed" mt={3}>{plugin.description}</Text>
            </div>
            <Group gap={6} wrap="nowrap">
              <ActionIcon size="sm" variant="subtle" color="gray" aria-label={`Reload ${plugin.name}`} loading={building?.id === plugin.id} disabled={!plugin.enabled || busy} onClick={() => plugin.host ? setTarget({ plugin, action: "reload" }) : reload(plugin)}><IconRefresh size={16}/></ActionIcon>
              <Switch size="sm" aria-label={`Enable ${plugin.name}`} checked={plugin.enabled} disabled={busy}
                onChange={() => plugin.host && plugin.enabled ? setTarget({ plugin, action: "disable" }) : toggle(plugin)}/>
            </Group>
          </Group>
        </article>)}
        </section>
        <section className="settings-section" aria-label="Backend server">
          <Stack gap="sm">
            <Group justify="space-between"><Text size="xs" c="dimmed">Server</Text><Text size="xs" c="dimmed"><span className="connected-dot"/>Connected</Text></Group>
            <TextInput label="WebSocket endpoint" size="sm" defaultValue="ws://127.0.0.1:8788/ws"/>
            <Group gap="xs"><Button size="xs" variant="default" disabled>Save and reload</Button><Button size="xs" variant="subtle" color="gray" disabled>Reset to default</Button></Group>
          </Stack>
        </section>
        <Text component="footer" size="xs" fz={11} c="dimmed" pt={22} pb={14}>Pi Chat dev</Text>
      </div>
    </Modal>
    <Modal opened={!!target} onClose={() => setTarget(null)} title={target ? `${target.action === "disable" ? "Disable" : "Reload"} ${target.plugin.name}?` : ""} centered>
      <Text size="sm">{target?.action === "disable" ? "This disables the plugin for every client connected to this server." : "This reloads the plugin for every connected client. Chat sessions stay open."}</Text>
      <Group justify="flex-end" gap="xs" mt="lg">
        <Button variant={target?.action === "reload" && canBuild(target.plugin) ? "default" : "filled"} color={target?.action === "disable" ? "red" : "gray"} onClick={confirm}>{target?.action === "disable" ? "Disable" : "Reload"}</Button>
        {target?.action === "reload" && canBuild(target.plugin) && <Button onClick={rebuild}>Rebuild &amp; reload</Button>}
      </Group>
    </Modal>
  </>;
}
