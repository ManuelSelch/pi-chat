import { ActionIcon, Menu, UnstyledButton } from "@mantine/core";
import { IconArrowsMaximize, IconArrowsMinimize, IconCheck, IconFiles, IconGitCompare, IconListTree, IconRefresh, IconSettings } from "@tabler/icons-react";
import type { Ref } from "react";

export type View = "changes" | "files";

interface Props {
  view: View;
  onView(view: View): void;
  tree: boolean;
  onTree(): void;
  treeToggle: Ref<HTMLButtonElement>;
  wrap: boolean;
  onWrap(): void;
  preview: boolean;
  onRefresh(): void;
}

export function ViewerToolbar(p: Props) {
  return <header className="viewer-toolbar">
    <div className="tree-slot" data-element="File tree toggle at left edge">
      <ActionIcon ref={p.treeToggle} size={28} variant="subtle" color="gray" aria-controls="file-tree"
        aria-label={p.tree ? "Hide file tree" : "Show file tree"} aria-expanded={p.tree} onClick={p.onTree}>
        <IconListTree size={17} />
      </ActionIcon>
    </div>
    <div className="view-tabs" role="group" aria-label="Plugin view">
      <UnstyledButton aria-pressed={p.view === "changes"} onClick={() => p.onView("changes")}><IconGitCompare size={15} />Changes</UnstyledButton>
      <UnstyledButton aria-pressed={p.view === "files"} onClick={() => p.onView("files")}><IconFiles size={15} />Files</UnstyledButton>
    </div>
    <div className="toolbar-actions">
      <Menu position="bottom-end" offset={5} shadow="md" width={170}>
        <Menu.Target>
          <ActionIcon size={28} variant="subtle" color="gray" aria-label="View options" data-element="View options menu"><IconSettings size={16} /></ActionIcon>
        </Menu.Target>
        <Menu.Dropdown>
          <Menu.Item role="menuitemcheckbox" aria-checked={p.wrap} disabled={p.preview} onClick={p.onWrap}
            rightSection={p.wrap ? <IconCheck size={14} /> : null} fz="xs">Wrap long lines</Menu.Item>
        </Menu.Dropdown>
      </Menu>
      <ActionIcon size={28} variant="subtle" color="gray" aria-label={p.view === "changes" ? "Refresh changes" : "Refresh files"} onClick={p.onRefresh}>
        <IconRefresh size={16} />
      </ActionIcon>
    </div>
  </header>;
}

export function AppBar({ split, onSplit }: { split: boolean; onSplit(): void }) {
  return <header className="app-bar">
    <span className="brand">π</span><strong>Pi Chat</strong><span className="project">pi-chat</span>
    <ActionIcon variant="subtle" color="gray" aria-label={split ? "Expand side panel" : "Restore split view"} onClick={onSplit}>
      {split ? <IconArrowsMaximize size={17} /> : <IconArrowsMinimize size={17} />}
    </ActionIcon>
  </header>;
}
