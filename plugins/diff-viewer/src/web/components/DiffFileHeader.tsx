import { FileIdentity } from "@manuelselch/pi-code-review/navigation";
import { UnstyledButton } from "@mantine/core";
import { IconChevronDown, IconChevronRight } from "@tabler/icons-react";
import { useId } from "react";
import type { RenderFile } from "../lib/diff-items.js";
import { ChangeCounts } from "./ChangeCounts.js";
import { MarkdownModeControl } from "./MarkdownModeControl.js";

export function DiffFileHeader({entry,collapsed,onToggle,onPreview}:{entry:RenderFile;collapsed:boolean;onToggle():void;onPreview?():void}) {
  const {file,placeholder} = entry;
  const renameId = useId();
  return <div data-diff-file={file.path}>
    <header className="flex min-h-[38px] items-center gap-2 rounded-t-md border-b border-(--mantine-color-default-border) bg-(--mantine-color-default) px-2.5">
      <UnstyledButton className="flex min-w-0 flex-1 flex-col justify-center self-stretch" aria-expanded={!collapsed}
        aria-label={(collapsed ? "Expand " : "Collapse ")+file.path}
        aria-describedby={file.oldPath ? renameId : undefined} onClick={onToggle}>
        <span className={`flex min-w-0 items-center gap-2${file.oldPath ? " min-h-[37px]" : ""}`}>
          {collapsed ? <IconChevronRight size={14} className="shrink-0"/> : <IconChevronDown size={14} className="shrink-0"/>}
          <FileIdentity path={file.path}/>
        </span>
        {file.oldPath && <span id={renameId} className="-mt-1 truncate pb-1.5 pl-[22px] text-[11px] text-(--mantine-color-dimmed)">From {file.oldPath}</span>}
      </UnstyledButton>
      <div className="flex min-h-[37px] shrink-0 items-center gap-2 self-start">
        <ChangeCounts added={file.added} removed={file.removed}/>
        {!file.binary && /\.(?:md|markdown)$/i.test(file.path) && <MarkdownModeControl mode="diff" onChange={value=>{if(value==="preview") onPreview?.();}}/>}
      </div>
    </header>
    {!collapsed && placeholder && <div className="p-6 text-center text-xs text-(--mantine-color-dimmed)">{placeholder}</div>}
  </div>;
}
