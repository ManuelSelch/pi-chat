import { Stack, Switch, Text } from "@mantine/core";
import { useFileViewer } from "../stores/FileViewerProvider.js";
import { useFilesAgentAccess } from "../stores/agent-access.js";

export function FilesAgentAccess() {
  const { host } = useFileViewer();
  const access = useFilesAgentAccess(host.serverEndpoint);
  return <section role="group" aria-label="Agent access" className="px-4 py-3">
    <Text size="xs" c="dimmed" mb="xs">Agent access</Text>
    <Stack role="group" aria-label="Files" gap="sm">
      <Text size="sm" fw={500}>Files</Text>
      <Switch size="sm" label="Open" checked={access.isAllowed("open")} onChange={event => access.set("open", event.currentTarget.checked)} />
      <Switch size="sm" label="See" checked={access.isAllowed("see")} onChange={event => access.set("see", event.currentTarget.checked)} />
    </Stack>
  </section>;
}
