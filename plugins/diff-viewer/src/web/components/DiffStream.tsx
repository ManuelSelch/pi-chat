import { Suspense, useCallback, useMemo, useRef, useState, type ComponentType, type ReactNode } from "react";
import { FileBrowserLayout, type FileOrganization } from "@manuelselch/pi-code-review/navigation";
import { ActionIcon, Portal, Text, TextInput } from "@mantine/core";
import { IconSearch, IconX } from "@tabler/icons-react";
import type { ChangedFile } from "../../contract.js";
import { groupFiles } from "../../domain/file-navigation.js";
import type { ReviewActions } from "../hooks/use-review.js";
import type { LoadDocument } from "./DocumentPreview.js";
import type { DiffRendererHandle, DiffRendererProps } from "./DiffRenderer.js";
import { DiffSummary } from "./DiffSummary.js";
import { FileNavigation } from "./FileNavigation.js";

interface Props {
  Renderer:ComponentType<DiffRendererProps>; files:ChangedFile[];
  organization:FileOrganization; onOrganizationChange(value:FileOrganization):void;
  wrap?:boolean; review?:ReviewActions; loadDocument?:LoadDocument; onPreviewingChange?(previewing:boolean):void;
  panelActive?:boolean; header?:ReactNode; filterToolbar?:HTMLElement|null;
  empty?:ReactNode; scopeKey?:string; revisionKey?:string;
}

export function DiffStream({Renderer,files,organization,onOrganizationChange,wrap,review,loadDocument,
  onPreviewingChange,panelActive,header,filterToolbar,empty,scopeKey,revisionKey}:Props) {
  const renderer=useRef<DiffRendererHandle>(null);
  const [state,setState]=useState(()=>({scopeKey,query:"",selected:""}));
  if(state.scopeKey!==scopeKey) setState({scopeKey,query:"",selected:""});
  const {query,selected}=state;
  const orderedFiles=useMemo(()=>groupFiles(files).flatMap(group=>group.files),[files]);
  const visibleFiles=useMemo(()=>orderedFiles.filter(file=>file.path.toLowerCase().includes(query.toLowerCase())),[orderedFiles,query]);
  const active=visibleFiles.some(file=>file.path===selected) ? selected : visibleFiles[0]?.path ?? "";
  const select=useCallback((path:string)=>setState(current=>current.selected===path ? current : {...current,selected:path}),[]);
  function filterFiles(value:string) {
    setState(current=>({...current,query:value}));
    renderer.current?.resetScroll();
  }
  return <>
    <FileBrowserLayout active={panelActive} filter={<TextInput aria-label="Filter files by path" placeholder="Filter files…" size="xs"
      leftSection={<IconSearch size={13}/>} disabled={!files.length} value={query} onChange={event=>filterFiles(event.currentTarget.value)}/>}
      navigation={close=><FileNavigation key={scopeKey} organization={organization} onOrganizationChange={onOrganizationChange}
        files={visibleFiles} selected={active} onSelect={path=>{select(path);renderer.current?.choose(path);close();}}/>}>
      {(treeVisible,focusToggle)=><>
        {header}
        {filterToolbar && !treeVisible && query && <Portal target={filterToolbar}>
          <div className="order-last ml-auto flex min-w-0 max-w-[32%] shrink-0 items-center gap-1 self-center rounded-sm bg-(--mantine-color-default) pl-1.5">
            <Text component="span" size="xs" className="min-w-0 truncate">Filter: {query}</Text>
            <ActionIcon size="xs" color="gray" variant="subtle" aria-label="Clear file filter" className="shrink-0"
              onClick={()=>{focusToggle();filterFiles("");}}><IconX size={12}/></ActionIcon>
          </div>
        </Portal>}
        {files.length ? <Suspense fallback={<div role="status" className="p-4 text-xs text-(--mantine-color-dimmed)">Loading diff renderer…</div>}>
          <Renderer key={revisionKey} ref={renderer} files={orderedFiles} visibleFiles={visibleFiles} active={active} onSelect={select}
            wrap={wrap} review={review} loadDocument={loadDocument} onPreviewingChange={onPreviewingChange}/>
        </Suspense> : empty}
      </>}
    </FileBrowserLayout>
    {files.length>0 && <DiffSummary files={visibleFiles}/>}
  </>;
}
