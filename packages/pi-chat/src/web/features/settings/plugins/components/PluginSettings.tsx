import { useState } from "react";
import { ActionIcon, Badge, Button, Group, Modal, Switch, Text } from "@mantine/core";
import { IconFolderSearch, IconRefresh } from "@tabler/icons-react";
import type { BrowserPluginSnapshot } from "../../../../app/plugins/browser-plugin-manager.js";

type PluginRow = BrowserPluginSnapshot["plugins"][number];
interface PluginSettingsProps {
  plugins: readonly PluginRow[];
  connected: boolean;
  busy: boolean;
  scanning?: boolean;
  error?: string;
  notice?: string;
  onRescan?: () => void;
  onEnable(id: string, enabled: boolean): void;
  onRestart(id: string): void;
}
const labels = { disabled: "Disabled", starting: "Starting", stopping: "Stopping", failed: "Failed", active: "Active" };

/** Values and callbacks only; confirmation is local presentation state. */
export function PluginSettings({ plugins, connected, busy, scanning, error, notice, onEnable, onRestart, onRescan }: PluginSettingsProps) {
  const [confirmation, setConfirmation] = useState<{ id: string; restart: boolean } | null>(null);
  const target = plugins.find(plugin => plugin.id === confirmation?.id);
  function request(plugin: PluginRow, restart: boolean) {
    if (plugin.host && (restart || plugin.enabled)) setConfirmation({ id: plugin.id, restart });
    else if (restart) onRestart(plugin.id);
    else onEnable(plugin.id, !plugin.enabled);
  }
  const blocked = (plugin: PluginRow) => busy || !!plugin.blocker || plugin.status === "starting" || plugin.status === "stopping" || (plugin.host && !connected);
  return <>
    <div>
      <Group justify="space-between" mb="xs">
        <Text size="xs" c="dimmed">Plugins</Text>
        {onRescan && <ActionIcon size="sm" variant="subtle" color="gray" aria-label="Rescan plugins" loading={scanning} disabled={busy || !connected} onClick={onRescan}><IconFolderSearch size={16}/></ActionIcon>}
      </Group>
        {notice && <Text size="xs" c="dimmed" role="status" mb="sm">{notice}</Text>}
        {!connected && <Text size="xs" c="yellow" py={8} role="status">Server disconnected. Server-wide controls are unavailable.</Text>}
        {error && <Text size="xs" c="red" role="alert" mb="sm">{error}</Text>}
        {plugins.map((plugin, index) => <div key={plugin.id} role="group" aria-label={`${plugin.name} plugin`} data-scope={plugin.host ? "server" : "browser"} style={{ padding: "13px 0", borderTop: index ? "1px solid var(--mantine-color-default-border)" : undefined }}>
          <Group gap={12} wrap="nowrap" align="flex-start">
            <div style={{ flex: 1, minWidth: 0 }}>
              <Group gap={8}><Text size="sm" fw={500}>{plugin.name}</Text>
                {plugin.status !== "active" && plugin.status !== "disabled" && <Badge size="xs" variant="light" color={plugin.status === "failed" ? "red" : "gray"}>{labels[plugin.status]}</Badge>}
              </Group>
              <Text size="xs" c="dimmed" mt={3}>{plugin.description}</Text>
            </div>
            <Group gap={6} wrap="nowrap">
              <ActionIcon size="sm" variant="subtle" color="gray" aria-label={`${plugin.status === "failed" ? "Retry" : "Reload"} ${plugin.name}`} disabled={!plugin.enabled || blocked(plugin)} onClick={() => request(plugin, true)}><IconRefresh size={16}/></ActionIcon>
              <Switch size="sm" aria-label={`Enable ${plugin.name}`} checked={plugin.enabled} disabled={blocked(plugin)} onChange={() => request(plugin, false)}/>
            </Group>
          </Group>
          {plugin.error && <Text size="xs" c="red" mt={8} role="alert">{plugin.error}</Text>}
          {plugin.blocker && <Text size="xs" c="yellow" mt={8}>{plugin.blocker}</Text>}
        </div>)}
    </div>
    <Modal opened={!!target} onClose={() => setConfirmation(null)} title={target ? `${confirmation?.restart ? "Reload" : "Disable"} ${target.name}?` : ""} centered>
      <Text size="sm">{confirmation?.restart ? "This reloads the plugin for every connected client. Chat sessions stay open." : "This disables the plugin for every client connected to this server."}</Text>
      <Group justify="flex-end" mt="lg">
        <Button variant="default" onClick={() => setConfirmation(null)}>Cancel</Button>
        <Button color={confirmation?.restart ? "gray" : "red"} disabled={!target || blocked(target)} onClick={() => {
          if (!target || blocked(target)) return;
          if (confirmation?.restart) onRestart(target.id); else onEnable(target.id, false);
          setConfirmation(null);
        }}>{confirmation?.restart ? "Reload" : "Disable"}</Button>
      </Group>
    </Modal>
  </>;
}
