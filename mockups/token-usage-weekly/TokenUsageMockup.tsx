import { useState } from "react";
import { ActionIcon, Text } from "@mantine/core";
import { IconChartHistogram, IconLayoutSidebarRight } from "@tabler/icons-react";
import { ChatWorkspace } from "./ChatWorkspace";
import { SidePanel } from "./SidePanel";
import { UsagePanel, type PanelState } from "./UsagePanel";

const VALID_STATES: PanelState[] = ["populated", "loading", "empty", "error"];

function readState(): PanelState {
  const value = new URLSearchParams(location.search).get("state");
  return VALID_STATES.includes(value as PanelState) ? (value as PanelState) : "populated";
}

export function TokenUsageMockup() {
  const [state] = useState<PanelState>(readState);
  const [open, setOpen] = useState(() => new URLSearchParams(location.search).get("panel") !== "closed");
  const [expanded, setExpanded] = useState(() => !["split", "closed"].includes(new URLSearchParams(location.search).get("panel") ?? ""));

  return (
    <>
      {!expanded && <header className="shell-header">
        <Text fw={600} size="sm">Pi Chat</Text>
        <Text size="xs" c="dimmed">pi-chat</Text>
        <div className="shell-actions">
          {!open && <ActionIcon variant="subtle" color="gray" aria-label="Toggle side panel" onClick={() => setOpen(true)}><IconLayoutSidebarRight size={18} /></ActionIcon>}
        </div>
      </header>}
      <div className="parallel-workspace" data-panel-open={open} data-expanded={expanded}>
        {!expanded && <ChatWorkspace />}
        {open && (
          <SidePanel
            icon={<IconChartHistogram size={15} />}
            label="Usage"
            expanded={expanded}
            onToggleExpand={() => setExpanded((value) => !value)}
            onClose={() => setOpen(false)}
          >
            <UsagePanel state={state} />
          </SidePanel>
        )}
      </div>
    </>
  );
}
