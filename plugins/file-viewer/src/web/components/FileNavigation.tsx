import { useLayoutEffect, useMemo, useRef } from "react";
import { Button, Text } from "@mantine/core";
import { FileExplorer } from "@manuelselch/pi-code-review/navigation";
import type { ViewerState } from "../stores/FileViewerProvider.js";
import { FileTree } from "./FileTree.js";

interface Props {
  state:ViewerState; filtering:boolean; connected:boolean; visible:boolean;
  readScroll():number; saveScroll(top:number):void;
  onSelect(path:string):void; onToggle(path:string):void; onRetry(path:string):void; onScanRetry():void;
}
export function FileNavigation({state,filtering,connected,visible,readScroll,saveScroll,onSelect,onToggle,onRetry,onScanRetry}:Props) {
  const nav=useRef<HTMLElement>(null);
  const query=state.query.trim().toLowerCase();
  const files=useMemo(()=>state.searchFiles?.filter(file=>file.path.toLowerCase().includes(query)) ?? [],[state.searchFiles,query]);
  const ready=!filtering || !state.scanError && state.searchFiles!==null;
  useLayoutEffect(()=>{
    if(visible && ready && nav.current) nav.current.scrollTop=readScroll();
  },[visible,filtering,ready,readScroll]);
  const onScroll=(event:React.UIEvent<HTMLElement>)=>{if(visible) saveScroll(event.currentTarget.scrollTop);};
  if(!filtering) return <FileTree navigationRef={nav} onScroll={onScroll} directories={state.directories} expanded={state.expanded}
    selected={state.selected} loading={state.loading} errors={state.errors} onSelect={onSelect} onToggle={onToggle} onRetry={onRetry}/>;
  if(state.scanError) return <div className="p-2"><Text role="alert" size="xs" c="red">{state.scanError}</Text>
    <Button size="compact-xs" variant="subtle" disabled={!connected} onClick={onScanRetry}>Retry scan</Button></div>;
  if(!ready) return <Text role="status" size="xs" c="dimmed" p="xs">{connected ? "Scanning project…" : "Reconnect to filter files."}</Text>;
  if(!files.length) return <Text role="status" size="xs" c="dimmed" p="xs">No matching files</Text>;
  return <FileExplorer files={files} organization="folders" label="Project files" selected={state.selected}
    navigationRef={nav} onScroll={onScroll} onSelect={onSelect}/>;
}
