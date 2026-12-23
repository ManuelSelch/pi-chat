import type { ReactNode } from "react";
import { selectSettings } from "../../../app/stores/chat-selectors.js";
import { useAppController } from "../../../app/AppControllerContext.js";
import { useAgentation } from "../preferences/hooks/use-agentation.js";
import { PluginUIOutlet } from "../../../app/plugins/PluginProvider.js";
import { useTranscriptDensity } from "../preferences/hooks/use-transcript-density.js";
import { SettingsPanel } from "./SettingsPanel.js";
import { PluginSettingsContainer } from "../plugins/components/PluginSettingsContainer.js";
import { ServerSettingsContainer } from "../server/index.js";
import { VersionsContainer } from "../versions/components/VersionsContainer.js";

/** Keep preference ownership mounted independently of the workspace modal. */
export function SettingsContainer({ render }: { render: (content: ReactNode) => ReactNode }) {
  const chat = useAppController(selectSettings);
  const { app } = chat;
  const agentation = useAgentation();
  const transcript = useTranscriptDensity();
  return render(<SettingsPanel
    agentationEnabled={agentation.enabled}
    setAgentationEnabled={agentation.setEnabled}
    serverSettings={<ServerSettingsContainer preference={chat.serverEndpoint} connected={app.connection === "open"} failed={app.connection !== "open" && !!app.error} />}
    versions={<VersionsContainer />}
    pluginFeatureToggles={<PluginUIOutlet placement="settings.feature-toggles" />}
    agentAccess={<PluginUIOutlet placement="settings.agent-access" />}
    plugins={<PluginSettingsContainer/>}
    transcriptDensity={transcript.density}
    setTranscriptDensity={transcript.setDensity}
  />);
}
