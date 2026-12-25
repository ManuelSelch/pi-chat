import { Alert, Button, Group, Stack, Text, Title } from "@mantine/core";
import { IconCloudOff } from "@tabler/icons-react";
import { useWorkspaceConnection } from "../WorkspaceConnectionContext.js";

export function WorkspaceConnectionRecovery({ unreachable, centered }: { unreachable: boolean; centered: boolean }) {
  const connection = useWorkspaceConnection();
  if (!connection) return null;
  const heading = unreachable ? `${new URL(connection.target.active.endpoint).host} is unreachable` : undefined;
  const buttons = unreachable && <Group gap="xs" justify={centered ? "center" : "start"}>
    <Button size="compact-sm" variant="default" onClick={() => { void connection.retry().catch(() => undefined); }}>Retry connection</Button>
    <Button size="compact-sm" onClick={() => { void connection.capability.select(null).catch(() => undefined); }}>Back to {connection.capability.homeLabel}</Button>
  </Group>;

  if (unreachable && centered) return <Stack h="100%" align="center" justify="center" gap="xs" px="lg" ta="center">
    <IconCloudOff size={28} aria-hidden="true" />
    <Title order={2} size="h4">{heading}</Title>
    <Text size="sm" c="dimmed">Check your VPN connection and that the server is running.</Text>
    {buttons}
    {connection.error && <Text size="sm" c="red" role="alert">{connection.error}</Text>}
  </Stack>;
  if (!unreachable && !connection.error) return null;
  return <Alert title={heading} color="red" mx="md" mt="sm" role="alert">
    {buttons}
    {connection.error && <Text size="sm">{connection.error}</Text>}
  </Alert>;
}
