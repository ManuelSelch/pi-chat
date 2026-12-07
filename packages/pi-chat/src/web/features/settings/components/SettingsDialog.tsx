import type { ReactNode } from "react";
import { Stack, Switch, Text } from "@mantine/core";
import { IconSettings } from "@tabler/icons-react";
import { WorkspaceModal } from "../../../components/WorkspaceModal.js";
import classes from "./SettingsDialog.module.css";

interface SettingsDialogProps {
  opened: boolean;
  onClose: () => void;
  onBack?: () => void;
  instantExit?: boolean;
  returnFocusTarget?: () => HTMLElement | null;
  serverSettings: ReactNode;
  versions: ReactNode;
  agentationEnabled: boolean;
  setAgentationEnabled: (value: boolean) => void;
  pluginFeatureToggles: ReactNode;
  transcriptDensity: "comfortable" | "compact";
  setTranscriptDensity: (value: "comfortable" | "compact") => void;
}

export function SettingsDialog({ opened, onClose, onBack, instantExit, returnFocusTarget, serverSettings, versions, pluginFeatureToggles, transcriptDensity, setTranscriptDensity, agentationEnabled, setAgentationEnabled }: SettingsDialogProps) {
  return <WorkspaceModal opened={opened} onClose={onClose} onBack={onBack} instantExit={instantExit} returnFocusTarget={returnFocusTarget} title="Settings" header icon={<IconSettings size={17} />}>
    <div className={classes.content}>
      <section className={classes.section} role="group" aria-label="Preferences">
        <Text size="xs" c="dimmed" mb="xs">Preferences</Text>
        <Stack gap="sm" className={classes.preferences}>
          <Switch size="xs" checked={transcriptDensity === "compact"} onChange={event => setTranscriptDensity(event.currentTarget.checked ? "compact" : "comfortable")} label="Compact transcript" />
          {pluginFeatureToggles}
          <Switch size="xs" label="Agentation UI feedback" checked={agentationEnabled} onChange={event => setAgentationEnabled(event.currentTarget.checked)} />
        </Stack>
      </section>
      <section className={classes.section} role="group" aria-label="Backend server">
        {serverSettings}
      </section>
      {versions}
    </div>
  </WorkspaceModal>;
}
