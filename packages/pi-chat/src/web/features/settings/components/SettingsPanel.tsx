import type { ReactNode } from "react";
import { Stack, Switch, Text } from "@mantine/core";
import classes from "./SettingsPanel.module.css";

interface SettingsPanelProps {
  serverSettings: ReactNode;
  versions: ReactNode;
  agentationEnabled: boolean;
  setAgentationEnabled: (value: boolean) => void;
  pluginFeatureToggles: ReactNode;
  agentAccess?: ReactNode;
  plugins: ReactNode;
  transcriptDensity: "comfortable" | "compact";
  setTranscriptDensity: (value: "comfortable" | "compact") => void;
}

export function SettingsPanel({ serverSettings, versions, pluginFeatureToggles, agentAccess, plugins, transcriptDensity, setTranscriptDensity, agentationEnabled, setAgentationEnabled }: SettingsPanelProps) {
  return <div className={classes.content}>
      <section className={classes.section} role="group" aria-label="Preferences">
        <Text size="xs" c="dimmed" mb="xs">Preferences</Text>
        <Stack gap="sm" className={classes.preferences}>
          <Switch size="sm" checked={transcriptDensity === "compact"} onChange={event => setTranscriptDensity(event.currentTarget.checked ? "compact" : "comfortable")} label="Compact transcript" />
          {pluginFeatureToggles}
          <Switch size="sm" label="Agentation UI feedback" checked={agentationEnabled} onChange={event => setAgentationEnabled(event.currentTarget.checked)} />
        </Stack>
      </section>
      {agentAccess}
      <section className={classes.section} role="group" aria-label="Plugins">
        {plugins}
      </section>
      <section className={classes.section} role="group" aria-label="Backend server">
        {serverSettings}
      </section>
      {versions}
    </div>;
}
