import type { ReactNode } from "react";
import { ActionIcon } from "@mantine/core";
import { IconArrowsMaximize, IconArrowsMinimize, IconX } from "@tabler/icons-react";

interface SidePanelProps {
  icon: ReactNode;
  label: string;
  expanded: boolean;
  onToggleExpand(): void;
  onClose(): void;
  children: ReactNode;
}

export function SidePanel({ icon, label, expanded, onToggleExpand, onClose, children }: SidePanelProps) {
  return (
    <aside id="plugin-side-panel" className="viewer" data-expanded={expanded} aria-label="Side panel">
      <div className="side-panel-header">
        <span className="panel-tab">{icon}{label}</span>
        <ActionIcon variant="subtle" color="gray" aria-label={expanded ? "Restore split view" : "Expand side panel"} onClick={onToggleExpand}>
          {expanded ? <IconArrowsMinimize size={18} /> : <IconArrowsMaximize size={18} />}
        </ActionIcon>
        <ActionIcon variant="subtle" color="gray" aria-label="Close side panel" onClick={onClose}><IconX size={18} /></ActionIcon>
      </div>
      <div className="side-panel-content">{children}</div>
    </aside>
  );
}
