import { useMemo, useState } from "react";
import { Text, UnstyledButton } from "@mantine/core";
import { IconChevronDown, IconChevronRight } from "@tabler/icons-react";
import { FileTreeRow, FileKindIcon } from "@manuelselch/pi-code-review/navigation";
import type { ChangedFile } from "../../contract.js";
import { groupFiles, type FileKind, type NavigationNode } from "../../domain/file-navigation.js";

import { ChangeCounts } from "./ChangeCounts.js";
import { ChangeVolume } from "./ChangeVolume.js";

const rowClass = "mb-px flex min-h-7 w-full items-center gap-1.5 rounded-xs px-2 py-1 text-[11px] hover:bg-(--mantine-color-default-hover)";
interface Selection { selected:string; onSelect(path:string):void; maxVolume:number }
function NavigationRow({node,kind,selected,onSelect,maxVolume}:{node:NavigationNode;kind:FileKind} & Selection) {
  const [expanded,setExpanded] = useState(true);
  if (node.type==="folder") return <div>
    <FileTreeRow path={node.path} label={"Folder "+node.path} name={node.name} expanded={expanded}
      onClick={()=>setExpanded(current=>!current)} icon={<FileKindIcon kind={kind}/>}
      trailing={<><ChangeCounts added={node.added} removed={node.removed} className="w-[76px] text-[10px]"/><ChangeVolume added={node.added} removed={node.removed} max={maxVolume}/></>}/>
    {expanded && <div className="pl-2.5">{node.children.map(child=><NavigationRow key={child.path} node={child} kind={kind} selected={selected} onSelect={onSelect} maxVolume={maxVolume}/>)}</div>}
  </div>;
  return <FileTreeRow path={node.path} name={node.name} selected={node.path===selected}
    onClick={()=>onSelect(node.path)} icon={<FileKindIcon kind={kind}/>}
    trailing={<><Text component="span" size="10px" c={node.file.status==="A" ? "var(--pi-diff-added)" : node.file.status==="D" ? "var(--pi-diff-removed)" : "dimmed"}>{node.file.status}</Text><ChangeCounts added={node.file.added} removed={node.file.removed} className="w-[76px] text-[10px]"/><ChangeVolume added={node.file.added} removed={node.file.removed} max={maxVolume}/></>}/>;
}
function KindGroup({kind,nodes,count,added,removed,selected,onSelect,maxVolume}:{kind:FileKind;nodes:NavigationNode[];count:number;added:number;removed:number} & Selection) {
  const [expanded,setExpanded] = useState(true);
  return <section className="pb-2">
    <UnstyledButton aria-label={kind} aria-expanded={expanded} onClick={()=>setExpanded(current=>!current)} className={rowClass+" mt-2"}>
      {expanded ? <IconChevronDown size={12}/> : <IconChevronRight size={12}/>}<strong className="flex-1 text-left text-[11px] font-semibold">{kind}</strong><span className="text-[10px] text-(--mantine-color-dimmed)">{count}</span><ChangeCounts added={added} removed={removed} className="w-[76px] text-[10px]"/><ChangeVolume added={added} removed={removed} max={maxVolume}/>
    </UnstyledButton>
    {expanded && nodes.map(node=><NavigationRow key={node.path} node={node} kind={kind} selected={selected} onSelect={onSelect} maxVolume={maxVolume}/>)}
  </section>;
}
export function FileNavigation({files,selected,onSelect}:{files:ChangedFile[]} & Omit<Selection,"maxVolume">) {
  const groups = useMemo(()=>groupFiles(files),[files]);
  const maxVolume = Math.max(1,...files.map(file=>file.added+file.removed));
  return <nav tabIndex={0} aria-label="Changed files" className="min-h-0 flex-1 overflow-auto px-1.5 pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
    {groups.map(group=><KindGroup key={group.kind} kind={group.kind} nodes={group.nodes} count={group.files.length} added={group.added} removed={group.removed} selected={selected} onSelect={onSelect} maxVolume={maxVolume}/>)}
    {!files.length && <Text size="xs" c="dimmed" className="p-3">No matching files</Text>}
  </nav>;
}
