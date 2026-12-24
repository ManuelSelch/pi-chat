import { useLayoutEffect, useRef } from "react";
import { Button, Text } from "@mantine/core";
import { FileExplorer, FileOrganizationControl, type FileOrganization } from "@manuelselch/pi-code-review/navigation";
import type { ViewerState } from "../stores/FileViewerProvider.js";
import { FileTree } from "./FileTree.js";

interface Props {
  state:ViewerState; organization:FileOrganization; connected:boolean; visible:boolean;
  readScroll():number; saveScroll(top:number):void; onToggleCategory(key:string,initial:boolean):void;
  onOrganizationChange(value:FileOrganization):void; onSelect(path:string):void;
  onToggle(path:string):void; onRetry(path:string):void; onScanRetry():void;
}
export function FileNavigation(props:Props) {
  const {state,organization,visible,readScroll}=props;
  const folderNav=useRef<HTMLElement>(null);
  const categoryNav=useRef<HTMLElement>(null);
  const discovering=state.scanning || (!state.categoryFiles && !state.scanError);
  useLayoutEffect(()=>{
    const nav=organization==="folders" ? folderNav.current : categoryNav.current;
    if(visible && nav && (organization==="folders" || !discovering && !state.scanError)) nav.scrollTop=readScroll();
  },[visible,organization,readScroll,discovering,state.scanError]);
  return <>
    <FileOrganizationControl value={organization} onChange={props.onOrganizationChange}/>
    <div className={organization==="folders" ? "flex min-h-0 flex-1 flex-col" : "hidden"}>
      <FileTree navigationRef={folderNav} onScroll={event=>{if(visible && organization==="folders") props.saveScroll(event.currentTarget.scrollTop);}}
        directories={state.directories} expanded={state.expanded} selected={state.selected}
        loading={state.loading} errors={state.errors} onSelect={props.onSelect} onToggle={props.onToggle} onRetry={props.onRetry}/>
    </div>
    <div className={organization==="categories" ? "flex min-h-0 flex-1 flex-col" : "hidden"}>
      {discovering ? <Text role="status" size="xs" c="dimmed" p="xs">{props.connected ? "Scanning project…" : "Reconnect to discover categories."}</Text> :
        state.scanError && <div className="p-2"><Text role="alert" size="xs" c="red">{state.scanError}</Text><Button size="compact-xs" variant="subtle" disabled={!props.connected} onClick={props.onScanRetry}>Retry scan</Button></div>}
      <div className={!discovering && !state.scanError ? "flex min-h-0 flex-1 flex-col" : "hidden"}>
        <FileExplorer files={state.categoryFiles ?? []} organization="categories" label="Project files" selected={state.selected} onSelect={props.onSelect}
          expansion={state.categoryExpansion} onToggleExpansion={props.onToggleCategory} navigationRef={categoryNav}
          onScroll={event=>{if(visible && organization==="categories") props.saveScroll(event.currentTarget.scrollTop);}}/>
      </div>
    </div>
  </>;
}
