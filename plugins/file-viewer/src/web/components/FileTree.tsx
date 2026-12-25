import type { Ref, UIEventHandler } from "react";
import { Text, Button } from "@mantine/core";
import { FileTreeRow, FileKindIcon, fileKind } from "@manuelselch/pi-code-review/navigation";
import type { FileEntry } from "../../contract.js";

interface Props {
  navigationRef?:Ref<HTMLElement>; onScroll?:UIEventHandler<HTMLElement>;
  directories:Record<string,FileEntry[]>; expanded:readonly string[]; selected:string|null;
  loading:Record<string,boolean>; errors:Record<string,string>;
  onSelect(path:string):void; onToggle(path:string):void; onRetry(path:string):void;
}
export function FileTree(props:Props) {
  const entries=(path:string)=>{
    const error=props.errors["directory:"+path];
    if(error) return <li className="p-2"><Text role="alert" size="xs" c="red">{error}</Text><Button size="compact-xs" variant="subtle" onClick={()=>props.onRetry(path)}>Retry</Button></li>;
    if(props.loading["directory:"+path] && !props.directories[path]) return <li className="p-2"><Text role="status" size="xs" c="dimmed">Loading…</Text></li>;
    const files=props.directories[path] ?? [];
    if(!files.length) return <li className="p-2"><Text size="xs" c="dimmed">Empty folder</Text></li>;
    return files.map(entry=>{
      const folder=entry.kind==="directory";
      const expanded=props.expanded.includes(entry.path);
      return <li key={entry.path}>
        <FileTreeRow path={entry.path} name={entry.name}
          expanded={folder ? expanded : undefined} selected={!folder && props.selected===entry.path}
          icon={!folder && <FileKindIcon kind={fileKind(entry.path)} muted/>}
          onClick={()=>folder ? props.onToggle(entry.path) : props.onSelect(entry.path)}/>
        {folder && expanded && <ul className="my-0 ml-2 list-none border-l border-(--mantine-color-default-border) p-0 pl-[3px]">{entries(entry.path)}</ul>}
      </li>;
    });
  };
  return <nav ref={props.navigationRef} onScroll={props.onScroll} tabIndex={-1} aria-label="Project files" className="min-h-0 flex-1 overflow-auto px-[7px] pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"><ul className="m-0 list-none p-0">{entries("")}</ul></nav>;
}
