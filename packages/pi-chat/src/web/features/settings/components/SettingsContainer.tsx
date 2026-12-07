import { selectSettings } from "../../../app/stores/chat-selectors.js";
import { useAppController } from "../../../app/AppControllerContext.js";
import { useOverlays } from "../../../app/overlays/OverlayController.js";
import { useAgentation } from "../preferences/hooks/use-agentation.js";
import { PluginUIOutlet } from "../../../app/plugins/PluginProvider.js";
import { useTranscriptDensity } from "../preferences/hooks/use-transcript-density.js";
import { SettingsDrawer } from "./SettingsDrawer.js";
import { PluginSettingsContainer } from "../plugins/components/PluginSettingsContainer.js";
import { ServerSettingsContainer } from "../server/index.js";
import { VersionsContainer } from "../versions/components/VersionsContainer.js";

export function SettingsContainer() {
  const chat = useAppController(selectSettings);
  const overlays = useOverlays();
  const { app } = chat;
  const agentation = useAgentation();
  const transcript = useTranscriptDensity();
  
  return (
    <SettingsDrawer
      agentationEnabled={agentation.enabled}
      setAgentationEnabled={agentation.setEnabled}
      opened={overlays.state.settings}
      onClose={() => overlays.close("settings")}
      serverSettings={<ServerSettingsContainer preference={chat.serverEndpoint} connected={app.connection === "open"} failed={app.connection !== "open" && !!app.error} />}
      versions={<VersionsContainer endpoint={chat.serverEndpoint.endpoint} connected={app.connection === "open"} opened={overlays.state.settings} />}
      pluginFeatureToggles={<PluginUIOutlet placement="settings.feature-toggles" />}
      plugins={<PluginSettingsContainer/>}
      transcriptDensity={transcript.density}
      setTranscriptDensity={transcript.setDensity}
    />
  );
}
