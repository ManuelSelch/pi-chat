import { Alert, Button, Group, Stack, Text, TextInput } from "@mantine/core";
import { IconAlertCircle } from "@tabler/icons-react";

export interface ServerSettingsPanelProps {
  placeholder: string;
  connected: boolean;
  failed: boolean;
  draft: string;
  validation?: string;
  error?: string;
  warning?: string;
  otherHost: boolean;
  busy: boolean;
  canSave: boolean;
  canReset: boolean;
  onEdit: (value: string) => void;
  onSave: () => void;
  onReset: () => void;
}

export function ServerSettingsPanel(props: ServerSettingsPanelProps) {
  return <Stack gap="sm">
    <Group justify="space-between" wrap="nowrap">
      <Text size="xs" c="dimmed">Server</Text>
      <Group gap={6} wrap="nowrap">
        <span aria-hidden="true" style={{ width: 5, height: 5, borderRadius: "50%", background: `var(--mantine-color-${props.connected ? "green" : props.failed ? "red" : "gray"}-6)` }} />
        <Text size="xs" c="dimmed">{props.connected ? "Connected" : props.failed ? "Disconnected" : "Connecting"}</Text>
      </Group>
    </Group>
    {props.failed && <Alert color="red" icon={<IconAlertCircle size={16} />}>Could not connect. Check the address or reset to this page’s server.</Alert>}
    <TextInput
      label="WebSocket endpoint"
      size="sm"
      styles={{ label: { fontSize: 12, fontWeight: 400, marginBottom: 7 }, input: { fontSize: 12, background: "var(--mantine-color-body)" } }}
      placeholder={props.placeholder}
      value={props.draft}
      onChange={event => props.onEdit(event.currentTarget.value)}
      error={props.validation}
      disabled={props.busy}
      spellCheck={false}
      autoComplete="off"
    />
    {props.otherHost && !props.validation && <Alert color="yellow">This server requires Pi Chat at the same host and port. For another server, open its own Pi Chat URL instead.</Alert>}
    {props.warning && <Alert color="yellow">{props.warning}</Alert>}
    {props.error && <Alert color="red">{props.error}</Alert>}
    <Group gap="xs" wrap="wrap">
      <Button size="xs" variant="default" disabled={!props.canSave} onClick={props.onSave}>Save and reload</Button>
      <Button size="xs" variant="subtle" color="gray" disabled={!props.canReset} onClick={props.onReset}>Reset to default</Button>
    </Group>
  </Stack>;
}
