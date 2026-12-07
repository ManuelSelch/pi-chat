import { FileIdentity } from "@manuelselch/pi-code-review/navigation";
import { UnstyledButton } from "@mantine/core";
import { IconChevronDown, IconChevronRight } from "@tabler/icons-react";
import type { RenderFile } from "../lib/diff-items.js";
import { ChangeCounts } from "./ChangeCounts.js";
import { MarkdownModeControl } from "./MarkdownModeControl.js";

export function DiffFileHeader({entry,collapsed,onToggle,onPreview}:{entry:RenderFile;collapsed:boolean;onToggle():void;onPreview?():void}) {
  const {file,placeholder} = entry;
  return <div data-diff-file={file.path}>
    <div className="flex items-center justify-between gap-3 rounded-t-md border-b border-(--mantine-color-default-border) bg-(--mantine-color-default) min-h-[62px] px-3 py-2 text-[11px]">
      <UnstyledButton className="flex min-w-0 flex-1 items-center gap-2 text-[11px]" aria-expanded={!collapsed} aria-label={(collapsed ? "Expand " : "Collapse ")+file.path} onClick={onToggle}>
        {collapsed ? <IconChevronRight size={14} className="shrink-0"/> : <IconChevronDown size={14} className="shrink-0"/>}<span className="min-w-0">{file.oldPath && <span className="mb-1 block truncate text-[11px] text-(--mantine-color-dimmed)">From {file.oldPath} →</span>}<FileIdentity path={file.path}/></span>
      </UnstyledButton>
      <ChangeCounts added={file.added} removed={file.removed}/>
      {!file.binary && /\.(?:md|markdown)$/i.test(file.path) && <MarkdownModeControl mode="diff" onChange={value=>{if(value==="preview") onPreview?.();}}/>}
    </div>
    {!collapsed && placeholder && <div className="p-6 text-center text-xs text-(--mantine-color-dimmed)">{placeholder}</div>}
  </div>;
}
