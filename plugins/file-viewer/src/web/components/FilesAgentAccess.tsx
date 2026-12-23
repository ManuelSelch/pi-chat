import { Stack, Switch, Text } from "@mantine/core";
import { useFileViewer } from "../stores/FileViewerProvider.js";
import { useFilesAgentAccess } from "../stores/agent-access.js";

export function FilesAgentAccess() {
  const { host } = useFileViewer();
  const access = useFilesAgentAccess(host.serverEndpoint);
  return <Stack role="group" aria-label="Files" gap="sm" mt="xs">
    <Text size="sm" fw={500}>Files</Text>
    <Switch size="sm" label="Open" checked={access.isAllowed("open")} onChange={event => access.set("open", event.currentTarget.checked)} />
    <Switch size="sm" label="See" checked={access.isAllowed("see")} onChange={event => access.set("see", event.currentTarget.checked)} />
  </Stack>;
}
