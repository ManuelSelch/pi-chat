import { useLayoutEffect, useRef, useState } from "react";
import { Button, Stack, Text } from "@mantine/core";
import { hasVisibleDialog } from "../../../hooks/composer-focus.js";
import { selectSettings } from "../../../app/stores/chat-selectors.js";
import { useWorkspaceConnection } from "../../../app/WorkspaceConnectionContext.js";
import { isDesktopLocalEndpoint } from "../server/lib/workspace-target.js";
import { useAppController } from "../../../app/AppControllerContext.js";
import { useAgentation } from "../preferences/hooks/use-agentation.js";
import { PluginUIOutlet } from "../../../app/plugins/PluginProvider.js";
import { useTranscriptDensity } from "../preferences/hooks/use-transcript-density.js";
import { SettingsPanel, type SettingsSection } from "./SettingsPanel.js";
import { PluginSettingsContainer } from "../plugins/components/PluginSettingsContainer.js";
import { ServerSettingsContainer } from "../server/index.js";
import { DesktopServerSettings } from "../server/components/DesktopServerSettings.js";
import { VersionsContainer } from "../versions/components/VersionsContainer.js";

/** The route controls visibility; preference ownership remains app-lifetime. */
export function SettingsContainer({ open, onBack, onDismiss }: {
  open: boolean; onBack: () => void; onDismiss: () => void;
}) {
  const chat = useAppController(selectSettings);
  const { app } = chat;
  const connection = useWorkspaceConnection();
  const localDesktop = isDesktopLocalEndpoint(chat.serverEndpoint.endpoint);
  const agentation = useAgentation();
  const transcript = useTranscriptDensity();
  const [section, setSection] = useState<SettingsSection>("preferences");
  const page = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!open) { setSection("preferences"); return; }
    const focusPage = () => {
      const target = page.current;
      if (target && !target.contains(document.activeElement) && !hasVisibleDialog()) target.focus({ preventScroll: true });
    };
    if (!hasVisibleDialog()) focusPage();
    else {
      const frame = requestAnimationFrame(focusPage);
      return () => cancelAnimationFrame(frame);
    }
  }, [open]);

  useLayoutEffect(() => {
    if (!open) return;
    // A plugin operation can remove the focused control; Escape still belongs to Settings.
    function dismiss(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.defaultPrevented || event.isComposing || hasVisibleDialog()) return;
      event.preventDefault();
      onDismiss();
    }
    window.addEventListener("keydown", dismiss, true);
    return () => window.removeEventListener("keydown", dismiss, true);
  }, [open, onDismiss]);

  if (!open) return null;
  return <SettingsPanel
    section={section}
    onSectionChange={setSection}
    pageRef={page}
    onBack={onBack}
    agentationEnabled={agentation.enabled}
    setAgentationEnabled={agentation.setEnabled}
    serverSettings={connection?.target.switched ? <Stack align="start" gap="xs">
      <Text size="sm">Workspace target: {new URL(connection.target.active.endpoint).host}</Text>
      <Button variant="default" size="compact-sm" onClick={() => { void connection.capability.select(null).catch(() => undefined); }}>Back to {connection.capability.homeLabel}</Button>
      {connection.error && <Text size="sm" c="red" role="alert">{connection.error}</Text>}
    </Stack> : window.__piChatDesktop ? <DesktopServerSettings visible={section === "server"} /> : <ServerSettingsContainer preference={chat.serverEndpoint} connected={app.connection === "open"} failed={app.connection !== "open" && !!app.error} reload={reloadWorkspace} />}
    versions={<VersionsContainer />}
    pluginFeatureToggles={<PluginUIOutlet placement="settings.feature-toggles" />}
    agentAccess={<PluginUIOutlet placement="settings.agent-access" fallback={<Text c="dimmed" size="xs" mt={4}>No controls available yet.</Text>} />}
    plugins={<PluginSettingsContainer visible={section === "plugins"} localDesktop={localDesktop}/>}
    transcriptDensity={transcript.density}
    setTranscriptDensity={transcript.setDensity}
  />;
}

// Applying a server change reloads into the workspace, as it did before Settings had a route.
function reloadWorkspace() {
  const { search, hash } = window.location;
  window.location.replace(`/${search}${hash}`);
}
