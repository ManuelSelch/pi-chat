import { useState } from "react";
import { ActionIcon, Badge, Button, Drawer, Group, Modal, Select, Stack, Switch, Text, Textarea, Title } from "@mantine/core";
import { IconAdjustments, IconPlug, IconRefresh, IconSettings, IconServer, IconVersions } from "@tabler/icons-react";

type Status = "active" | "disabled" | "starting" | "stopping" | "failed";
type Plugin = { id: string; name: string; description: string; host: boolean; enabled: boolean; status: Status; error?: string };
const initial: Plugin[] = [
  { id: "folder-opening", name: "Folder opening", description: "Browse folders and start sessions", host: true, enabled: true, status: "active" },
  { id: "file-opening", name: "File opening", description: "Open files on the server", host: true, enabled: true, status: "active" },
  { id: "diff-viewer", name: "Diff viewer", description: "Review changes and send comments", host: true, enabled: true, status: "active" },
  { id: "file-viewer", name: "File viewer", description: "Browse files and add review comments", host: true, enabled: true, status: "active" },
  { id: "attachments", name: "Attachments", description: "Attach images to messages", host: true, enabled: true, status: "active" },
  { id: "browser", name: "Browser", description: "Open previews in the side panel", host: false, enabled: true, status: "active" },
  { id: "chimes", name: "Chimes", description: "Play sounds when a turn completes", host: false, enabled: true, status: "active" },
];
const statuses: Record<Status, string> = { active: "Active", disabled: "Disabled", starting: "Starting", stopping: "Stopping", failed: "Failed" };
function pluginsFor(state: string): Plugin[] {
  return initial.map(plugin => {
    if (state === "disabled") return { ...plugin, enabled: false, status: "disabled" };
    if (state === "error" && plugin.id === "diff-viewer") return { ...plugin, status: "failed", error: "Could not activate Diff viewer. Retry to start it again." };
    if (state === "busy" && plugin.id === "browser") return { ...plugin, status: "starting" };
    return { ...plugin };
  });
}
function PluginRow({ plugin, disconnected, blocker, onToggle, onRestart }: { plugin: Plugin; disconnected: boolean; blocker?: string; onToggle: () => void; onRestart: () => void }) {
  const pending = plugin.status === "starting" || plugin.status === "stopping";
  return <article className="plugin-row">
    <Group gap={12} wrap="nowrap" align="flex-start">
      <div className="plugin-info">
        <Group gap={8}><Text size="sm" fw={500}>{plugin.name}</Text>
          {plugin.status !== "active" && <Badge size="xs" variant="light" color={plugin.status === "failed" ? "red" : "gray"}>{statuses[plugin.status]}</Badge>}
        </Group>
        <Text size="xs" c="dimmed" mt={3}>{plugin.description}</Text>
        <Text size="xs" c="dimmed" mt={5}>{plugin.host ? "Server-wide" : "This browser"}</Text>
      </div>
      <Group gap={6} wrap="nowrap">
        <ActionIcon size="sm" variant="subtle" color="gray" aria-label={plugin.status === "failed" ? `Retry ${plugin.name}` : `Restart ${plugin.name}`} disabled={!plugin.enabled || pending || !!blocker || (plugin.host && disconnected)} onClick={onRestart}><IconRefresh size={16}/></ActionIcon>
        <Switch aria-label={`Enable ${plugin.name}`} checked={plugin.enabled} disabled={pending || !!blocker || (plugin.host && disconnected)} onChange={onToggle} size="sm"/>
      </Group>
    </Group>
    {plugin.error && <Text size="xs" c="red" mt={8} role="alert">{plugin.error}</Text>}
    {blocker && <Text size="xs" c="yellow" mt={8}>{blocker}</Text>}
  </article>;
}
export function PluginSettingsMockup() {
  const queryState = new URLSearchParams(location.search).get("state") ?? "normal";
  const [state, setState] = useState(queryState);
  const [plugins, setPlugins] = useState(() => pluginsFor(queryState));
  const [opened, setOpened] = useState(true);
  const [confirmation, setConfirmation] = useState<{ plugin: Plugin; operation: "disable" | "restart" } | null>(null);
  const [chimesEnabled, setChimesEnabled] = useState(true);
  const disconnected = state === "disconnected";
  function changeState(value: string) {
    setState(value); setPlugins(pluginsFor(value));
    const url = new URL(location.href); url.searchParams.set("state", value); history.replaceState(null, "", url);
  }
  function apply(plugin: Plugin, operation: "enable" | "disable" | "restart") {
    setConfirmation(null);
    const enabled = operation !== "disable";
    setPlugins(current => current.map(item => item.id === plugin.id ? { ...item, enabled, status: enabled ? "starting" : "stopping", error: undefined } : item));
    window.setTimeout(() => setPlugins(current => current.map(item => item.id === plugin.id ? { ...item, status: enabled ? "active" : "disabled" } : item)), 650);
  }
  function request(plugin: Plugin, operation: "enable" | "disable" | "restart") {
    if (plugin.host && operation !== "enable") setConfirmation({ plugin, operation });
    else apply(plugin, operation);
  }
  const enabledCount = plugins.filter(plugin => plugin.status === "active").length;
  return <div className="mock-workspace">
    <header className="workspace-header"><Text fw={600}>Pi Chat</Text><Badge color="gray" variant="outline">Mockup</Badge>
      <div className="state-picker"><Select aria-label="Mockup state" value={state} onChange={value => value && changeState(value)} data={[
        { value: "normal", label: "Normal" }, { value: "disabled", label: "All disabled" }, { value: "error", label: "Activation failed" },
        { value: "draft", label: "Unsent work" }, { value: "dependent", label: "Required by another plugin" },
        { value: "disconnected", label: "Disconnected" }, { value: "busy", label: "Starting" },
      ]}/></div>
      <ActionIcon aria-label="Open Settings" variant="subtle" color="gray" onClick={() => setOpened(true)}><IconSettings size={19}/></ActionIcon>
    </header>
    <main className="conversation"><Text size="sm" c="dimmed">You</Text><Text mt={8}>Review the changes in this project.</Text>
      <Text size="sm" c="dimmed" mt={36}>Assistant</Text><Text mt={8}>I’ll check the changes and highlight anything that needs attention.</Text>
      <Textarea className="composer" aria-label="Message" placeholder="Message Pi…" minRows={3}/>
    </main>
    <Drawer opened={opened} onClose={() => setOpened(false)} title="Settings" size="md" position="right" overlayProps={{ backgroundOpacity: 0.25 }}>
      <Stack gap="md">
        <section className="settings-panel"><Group gap={7} mb="sm"><IconAdjustments size={16}/><Text size="sm" fw={600}>Feature Toggles</Text></Group>
          <Switch label="Agentation UI feedback" defaultChecked={false}/>
          {plugins.find(plugin => plugin.id === "chimes")?.status === "active" && <Switch mt="sm" label="Completion sounds" checked={chimesEnabled} onChange={event => setChimesEnabled(event.currentTarget.checked)}/>}
          <Switch mt="sm" label="Compact transcript" defaultChecked/>
        </section>
        <section className="settings-panel">
          <Group justify="space-between" mb={4}><Group gap={7}><IconPlug size={16}/><Title order={3} size="sm">Plugins</Title></Group><Text size="xs" c="dimmed">{enabledCount} active</Text></Group>
          {disconnected && <Text size="xs" c="yellow" py={8} role="status">Server disconnected. Server-wide controls are unavailable.</Text>}
          {plugins.map(plugin => <PluginRow key={plugin.id} plugin={plugin} disconnected={disconnected}
            blocker={state === "draft" && plugin.id === "attachments" ? "Send or discard attached images before disabling or restarting." : state === "dependent" && plugin.id === "file-opening" ? "Required by Example integration. Disable it first." : undefined}
            onToggle={() => request(plugin, plugin.enabled ? "disable" : "enable")} onRestart={() => request(plugin, "restart")}/>)}
        </section>
        <section className="settings-panel"><Group gap={7}><IconServer size={16}/><Text size="sm" fw={600}>Backend server</Text></Group><Text size="xs" c="dimmed" mt={8}>ws://127.0.0.1:8788/ws</Text></section>
        <section className="settings-panel"><Group gap={7}><IconVersions size={16}/><Text size="sm" fw={600}>Versions</Text></Group><Text size="xs" c="dimmed" mt={8}>Pi Chat development</Text></section>
      </Stack>
    </Drawer>
    <Modal opened={!!confirmation} onClose={() => setConfirmation(null)} title={confirmation ? `${confirmation.operation === "disable" ? "Disable" : "Restart"} ${confirmation.plugin.name}?` : ""} centered>
      <Text size="sm">{confirmation?.operation === "disable" ? "This disables the plugin for every client connected to this server." : "This restarts the bundled plugin for every connected client."}</Text>
      <Group justify="flex-end" mt="lg"><Button variant="default" onClick={() => setConfirmation(null)}>Cancel</Button><Button color={confirmation?.operation === "disable" ? "red" : "gray"} onClick={() => confirmation && apply(confirmation.plugin, confirmation.operation)}>{confirmation?.operation === "disable" ? "Disable" : "Restart"}</Button></Group>
    </Modal>
  </div>;
}
