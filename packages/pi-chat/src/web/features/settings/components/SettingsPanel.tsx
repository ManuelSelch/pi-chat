import type { ReactNode, Ref } from "react";
import { ActionIcon, AppShell, Stack, Switch, Text, Title, UnstyledButton } from "@mantine/core";
import { IconAdjustmentsHorizontal, IconArrowLeft, IconEye, IconPlug, IconServer } from "@tabler/icons-react";
import { WorkspaceHeader, WORKSPACE_HEADER_HEIGHT } from "../../../components/WorkspaceHeader.js";
import classes from "./SettingsPanel.module.css";

const sections = [
  { id: "preferences", label: "Preferences", icon: IconAdjustmentsHorizontal },
  { id: "agent-access", label: "Agent access", icon: IconEye },
  { id: "plugins", label: "Plugins", icon: IconPlug },
  { id: "server", label: "Server", icon: IconServer },
] as const;
export type SettingsSection = typeof sections[number]["id"];

interface SettingsPanelProps {
  section: SettingsSection;
  onSectionChange: (section: SettingsSection) => void;
  pageRef: Ref<HTMLDivElement>;
  onBack: () => void;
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

export function SettingsPanel({ section, onSectionChange, pageRef, onBack, serverSettings, versions, pluginFeatureToggles, agentAccess, plugins, transcriptDensity, setTranscriptDensity, agentationEnabled, setAgentationEnabled }: SettingsPanelProps) {
  return <AppShell header={{ height: WORKSPACE_HEADER_HEIGHT }} ref={pageRef} tabIndex={-1} className={classes.page} role="region" aria-labelledby="settings-title">
    <WorkspaceHeader className={classes.header}>
      <ActionIcon aria-label="Back" variant="subtle" color="gray" onClick={onBack}><IconArrowLeft size={18} /></ActionIcon>
      <Text component="h1" id="settings-title" size="xs">Settings</Text>
    </WorkspaceHeader>
    <div className={classes.layout}>
      <div className={classes.sidebar}>
        <nav aria-label="Settings sections" className={classes.nav}>
          {sections.filter(item => item.id !== "server" || serverSettings !== null).map(({ id, label, icon }) => {
            const Icon = icon;
            return <UnstyledButton key={id} className={classes.link} aria-current={section === id ? "page" : undefined} onClick={() => onSectionChange(id)}>
              <Icon size={16} stroke={1.7} aria-hidden="true" />{label}
            </UnstyledButton>;
          })}
        </nav>
        {versions}
      </div>
      <main className={classes.main}>
        <div className={classes.content}>
          <Title id="settings-section-title" order={2} size="h3" mb="lg">{sections.find(item => item.id === section)?.label}</Title>
          <section hidden={section !== "preferences"} role="group" aria-label="Preferences">
            <Stack gap={0} className={classes.preferences}>
              <Switch size="sm" checked={transcriptDensity === "compact"} onChange={event => setTranscriptDensity(event.currentTarget.checked ? "compact" : "comfortable")} label="Compact transcript" />
              {pluginFeatureToggles}
              <Switch size="sm" label="Agentation UI feedback" checked={agentationEnabled} onChange={event => setAgentationEnabled(event.currentTarget.checked)} />
            </Stack>
          </section>
          <section hidden={section !== "agent-access"} className={classes.agentAccess} aria-labelledby="settings-section-title">
            {agentAccess ?? <Text c="dimmed" size="xs" mt={4}>No controls available yet.</Text>}
          </section>
          <section hidden={section !== "plugins"} role="group" aria-label="Plugins">
            {plugins}
          </section>
          {serverSettings !== null && <section hidden={section !== "server"} role="group" aria-label="Backend server">
            {serverSettings}
          </section>}
        </div>
      </main>
    </div>
  </AppShell>;
}
