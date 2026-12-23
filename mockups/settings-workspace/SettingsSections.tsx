import { useState } from "react";
import { ActionIcon, Alert, Button, Group, Modal, Stack, Switch, Text, TextInput } from "@mantine/core";
import { IconFolderSearch, IconRefresh } from "@tabler/icons-react";

const plugins = [
  { name: "Files", description: "Browse and open workspace files.", host: true },
  { name: "Changes", description: "Review workspace changes.", host: true },
  { name: "Browser", description: "Open web content alongside the conversation.", host: false },
  { name: "Chimes", description: "Play notification sounds.", host: false },
];

export function PluginSection({ connected, chimesEnabled, setChimesEnabled }: {
  connected: boolean; chimesEnabled: boolean; setChimesEnabled: (value: boolean) => void;
}) {
  const [disabled, setDisabled] = useState<string[]>([]);
  const [notice, setNotice] = useState("");
  const [confirmation, setConfirmation] = useState<{ name: string; action: "Disable" | "Reload" } | null>(null);

  function setEnabled(name: string, value: boolean) {
    if (name === "Chimes") setChimesEnabled(value);
    else setDisabled(current => value ? current.filter(item => item !== name) : [...current, name]);
    setNotice("");
  }
  function reload(name: string, rebuild = false) {
    setNotice(`${name} ${rebuild ? "rebuilt and " : ""}reloaded.`);
  }

  return <>
    <section className="plugin-list" aria-label="Installed plugins" data-element="installed-plugins">
      <Group justify="space-between" className="plugin-list-header">
        <Text fw={600} size="sm">Installed plugins</Text>
        <ActionIcon size="sm" variant="subtle" color="gray" aria-label="Rescan plugins" disabled={!connected} onClick={() => setNotice("Plugin scan complete.")}><IconFolderSearch size={16} /></ActionIcon>
      </Group>
      {!connected && <Text size="sm" c="yellow" role="status">Server disconnected. Server-wide controls are unavailable.</Text>}
      {notice && <Text size="xs" c="dimmed" role="status">{notice}</Text>}
      {plugins.map(plugin => {
        const enabled = plugin.name === "Chimes" ? chimesEnabled : !disabled.includes(plugin.name);
        const unavailable = plugin.host && !connected;
        return <div key={plugin.name} className="setting-row plugin-row" role="group" aria-label={`${plugin.name} plugin`}>
          <div><Text size="sm" fw={500}>{plugin.name}</Text><Text size="xs" c="dimmed">{plugin.description}</Text></div>
          <Group gap={8} wrap="nowrap">
            <ActionIcon size="sm" variant="subtle" color="gray" aria-label={`Reload ${plugin.name}`} disabled={!enabled || unavailable} onClick={() => plugin.host ? setConfirmation({ name: plugin.name, action: "Reload" }) : reload(plugin.name)}><IconRefresh size={16} /></ActionIcon>
            <Switch size="sm" aria-label={`Enable ${plugin.name}`} checked={enabled} disabled={unavailable} onChange={() => plugin.host && enabled ? setConfirmation({ name: plugin.name, action: "Disable" }) : setEnabled(plugin.name, !enabled)} />
          </Group>
        </div>;
      })}
    </section>
    <section className="agent-access" aria-labelledby="agent-access-heading" data-element="agent-access-location">
      <Text component="h3" id="agent-access-heading" fw={600} size="sm">Agent access</Text>
      <Text size="xs" c="dimmed">No controls available yet.</Text>
    </section>
    <Modal opened={!!confirmation} onClose={() => setConfirmation(null)} title={confirmation ? `${confirmation.action} ${confirmation.name}?` : undefined} centered>
      <Text size="sm">{confirmation?.action === "Reload" ? "This reloads the plugin for every connected client. Chat sessions stay open." : "This disables the plugin for every client connected to this server."}</Text>
      <Group justify="flex-end" gap="xs" mt="lg">
        <Button size="xs" variant="default" color={confirmation?.action === "Disable" ? "red" : "gray"} onClick={() => {
          if (!confirmation) return;
          if (confirmation.action === "Disable") setEnabled(confirmation.name, false);
          else reload(confirmation.name);
          setConfirmation(null);
        }}>{confirmation?.action}</Button>
        {confirmation?.action === "Reload" && <Button size="xs" onClick={() => { reload(confirmation.name, true); setConfirmation(null); }}>Rebuild &amp; reload</Button>}
      </Group>
    </Modal>
  </>;
}

const defaultEndpoint = "ws://localhost:3000/api/ws";

function validEndpoint(value: string) {
  try { return ["ws:", "wss:"].includes(new URL(value).protocol); }
  catch { return false; }
}

export function ServerSection({ disconnected }: { disconnected: boolean }) {
  const [saved, setSaved] = useState(disconnected ? "ws://localhost:4321/api/ws" : defaultEndpoint);
  const [endpoint, setEndpoint] = useState(saved);
  const [failed, setFailed] = useState(disconnected);
  const invalid = !!endpoint && !validEndpoint(endpoint);
  const otherHost = !invalid && !!endpoint && new URL(endpoint).host !== new URL(defaultEndpoint).host;

  return <Stack gap="md" data-element="settings-server-controls">
    <div className="connection" role="status" data-connected={!failed}><span />{failed ? "Disconnected" : "Connected"}</div>
    {failed && <Alert color="red">Could not connect. Check the address or reset to this page’s server.</Alert>}
    <TextInput label="WebSocket endpoint" value={endpoint} placeholder={defaultEndpoint} onChange={event => setEndpoint(event.currentTarget.value)} spellCheck={false} autoComplete="off" error={invalid ? "Enter a valid ws:// or wss:// address." : undefined} />
    {otherHost && <Alert color="yellow">This server requires Pi Chat at the same host and port. For another server, open its own Pi Chat URL instead.</Alert>}
    <Group gap="xs">
      <Button size="xs" variant="default" disabled={!endpoint || invalid || otherHost || endpoint === saved} onClick={() => { setSaved(endpoint); setFailed(false); }}>Save and reload</Button>
      <Button size="xs" variant="subtle" color="gray" disabled={saved === defaultEndpoint && endpoint === saved} onClick={() => { setEndpoint(defaultEndpoint); setSaved(defaultEndpoint); setFailed(false); }}>Reset to default</Button>
    </Group>
  </Stack>;
}
