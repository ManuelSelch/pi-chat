import { UnstyledButton, Text, Button } from "@mantine/core";
import { IconChevronDown, IconChevronRight, IconFile, IconFolder, IconFolderOpen } from "@tabler/icons-react";
import type { FileEntry } from "../../contract.js";

interface Props {
  directories:Record<string,FileEntry[]>; expanded:readonly string[]; selected:string|null;
  loading:Record<string,boolean>; errors:Record<string,string>;
  onSelect(path:string):void; onToggle(path:string):void; onRetry(path:string):void;
}
export function FileTree(props:Props) {
  const entries=(path:string,depth:number)=>{
    const error=props.errors["directory:"+path];
    if(error) return <li className="p-2"><Text role="alert" size="xs" c="red">{error}</Text><Button size="compact-xs" variant="subtle" onClick={()=>props.onRetry(path)}>Retry</Button></li>;
    if(props.loading["directory:"+path] && !props.directories[path]) return <li className="p-2"><Text role="status" size="xs" c="dimmed">Loading…</Text></li>;
    const files=props.directories[path] ?? [];
    if(!files.length) return <li className="p-2"><Text size="xs" c="dimmed">Empty folder</Text></li>;
    return files.map(entry=>{
      const folder=entry.kind==="directory";
      const expanded=props.expanded.includes(entry.path);
      return <li key={entry.path}>
        <UnstyledButton aria-label={entry.path} aria-expanded={folder ? expanded : undefined} aria-current={!folder && props.selected===entry.path ? "page" : undefined}
          onClick={()=>folder ? props.onToggle(entry.path) : props.onSelect(entry.path)}
          className="flex min-h-[30px] w-full items-center gap-1.5 pr-2 text-xs text-(--mantine-color-text) hover:bg-(--mantine-color-default-hover) aria-[current=page]:bg-(--mantine-color-default-hover) aria-[current=page]:font-semibold"
          style={{paddingLeft:10+depth*14}}>
          {folder ? <>{expanded ? <IconChevronDown size={12} className="shrink-0"/> : <IconChevronRight size={12} className="shrink-0"/>}{expanded ? <IconFolderOpen size={15} className="shrink-0"/> : <IconFolder size={15} className="shrink-0"/>}</> : <><span className="w-3 shrink-0"/><IconFile size={15} className="shrink-0"/></>}
          <span className="whitespace-nowrap">{entry.name}</span>
        </UnstyledButton>
        {folder && expanded && <ul className="m-0 list-none p-0">{entries(entry.path,depth+1)}</ul>}
      </li>;
    });
  };
  return <nav aria-label="Project files" className="min-h-0 w-[185px] min-w-[135px] max-w-[40%] shrink-0 resize-x overflow-auto border-r border-(--mantine-color-default-border) bg-(--pi-sidebar-bg) py-2 min-[1400px]:w-[220px] max-[520px]:w-[135px]"><ul className="m-0 list-none p-0">{entries("",0)}</ul></nav>;
}
