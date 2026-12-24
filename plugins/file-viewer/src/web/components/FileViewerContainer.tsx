import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { PluginSidePanelProps } from "@manuelselch/pi-sdk/plugins";
import { ActionIcon, Button, Group, Text } from "@mantine/core";
import { IconCode, IconEye, IconFile, IconMessagePlus, IconTextWrap } from "@tabler/icons-react";
import { FileBrowserLayout, FileIdentity } from "@manuelselch/pi-code-review/navigation";
import { MarkdownViewControl, isMarkdownPath, type MarkdownViewOption } from "@manuelselch/pi-code-review/markdown/view";
import { useFileViewerPanel } from "../hooks/use-file-viewer.js";
import { readFileSelection } from "./read-file-selection.js";
import { FileNavigation } from "./FileNavigation.js";
import { ReviewFooter } from "./ReviewFooter.js";
const SourceView=lazy(()=>import("./SourceView.js").then(module=>({default:module.SourceView})));
const MarkdownFilePreview=lazy(()=>import("./MarkdownFilePreview.js").then(module=>({default:module.MarkdownFilePreview})));
type View="source"|"preview";
const viewOptions:MarkdownViewOption<View>[]=[{value:"source",label:"Source",icon:<IconCode size={15}/>},{value:"preview",label:"Preview",icon:<IconEye size={15}/>}];

export function FileViewerContainer({ renderToolbar, RefreshAction }: PluginSidePanelProps<ReactNode>) {
  const view=useFileViewerPanel();
  const {state,file,loading,scope,registerSelectionReader}=view;
  const content=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    if(!scope) return;
    return registerSelectionReader(scope,()=>content.current ? readFileSelection(content.current) : "");
  },[scope,registerSelectionReader]);
  const [mode,setMode]=useState<View>("source");
  const [treeToolbar,setTreeToolbar]=useState<HTMLSpanElement|null>(null);
  const markdown=!!file && isMarkdownPath(file.path);
  const preview=markdown && mode==="preview";
  useEffect(()=>{if(!markdown || state.target) setMode("source");},[markdown,state.target]);
  const currentComments=useMemo(()=>file ? state.comments.filter(comment=>comment.path===file.path && comment.hash===file.hash) : [],[file,state.comments]);
  if(!view.scope) return <Text size="sm" c="dimmed" p="md">Open a conversation to browse its project.</Text>;
  const error=state.selected && state.errors["file:"+state.selected];
  const queries = ["directory:", ...state.expanded.map(path => "directory:" + path), ...(state.selected ? ["file:" + state.selected] : [])];
  const scanning = view.organization === "categories";
  const refreshing = (scanning && state.scanning) || queries.some(query => state.loading[query]);
  const failed = (scanning && !!state.scanError) || queries.some(query => !!state.errors[query]);
  return <div className="flex min-h-0 flex-1 flex-col">
    {renderToolbar(<>
      <span className="contents" ref={setTreeToolbar}/>
      <RefreshAction label="Refresh files" retryLabel="Retry files"
        disabled={!view.host.connected || state.sending}
        state={refreshing ? "loading" : failed ? "error" : "idle"} onRefresh={view.onRefresh}/>
    </>)}
    {!view.host.connected && <Text role="status" size="xs" c="dimmed" p="xs">Disconnected. Reconnect to read files or send comments.</Text>}
    <FileBrowserLayout treeToolbar={treeToolbar} navigation={(close,visible)=><FileNavigation visible={visible} readScroll={view.readScroll} saveScroll={view.saveScroll} onToggleCategory={view.onToggleCategory} state={state} organization={view.organization} connected={view.host.connected} onOrganizationChange={view.onOrganizationChange} onScanRetry={view.onScanRetry} onSelect={path=>{view.onSelect(path);close();}} onToggle={view.onToggle} onRetry={view.onRetry}/>}>
      {()=><section aria-label="File viewer" className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="flex min-h-[62px] shrink-0 items-center justify-between gap-2 border-b border-(--mantine-color-default-border) bg-(--mantine-color-default) px-3 py-2">
          <div className="min-w-0 flex-1">{state.selected ? <FileIdentity path={state.selected}/> : <Text size="xs" c="dimmed">Select a file</Text>}</div>
          <Group gap={3} wrap="nowrap">
            {markdown && <MarkdownViewControl<View> label="Markdown view" value={mode} data={viewOptions} onChange={setMode}/>}
            {file && <ActionIcon size="sm" variant="subtle" color="gray" aria-label="Add comment on first line" disabled={preview || state.sending || loading || !!state.editor} onClick={()=>view.onBegin(1)}><IconMessagePlus size={15}/></ActionIcon>}
            {/* Preview keeps the slot so the neighbouring header controls never shift. */}
            <span className={preview ? "invisible inline-flex" : "inline-flex"} aria-hidden={preview || undefined}>
              <ActionIcon size="sm" variant={state.wrap ? "light" : "subtle"} color="gray" aria-label="Wrap lines" aria-pressed={state.wrap} disabled={preview} onClick={view.onWrap}><IconTextWrap size={16}/></ActionIcon>
            </span>
          </Group>
        </div>
        {loading ? <Text role="status" size="xs" c="dimmed" p="md">Loading file…</Text> : error ? <div className="p-4"><Text role="alert" size="xs" c="red">{error}</Text><Button size="compact-xs" variant="subtle" disabled={!view.host.connected} onClick={view.onRefresh}>Retry</Button></div> : file ?
          <div ref={content} className="relative flex min-h-0 min-w-0 flex-1 flex-col">
            {preview && <Suspense fallback={<Text role="status" size="xs" c="dimmed" p="md">Loading Markdown renderer…</Text>}><MarkdownFilePreview file={file}/></Suspense>}
            <div aria-hidden={preview || undefined} inert={preview || undefined} className={preview ? "invisible absolute inset-0 overflow-hidden" : "flex min-h-0 min-w-0 flex-1 flex-col"}>
              <Suspense fallback={<Text role="status" size="xs" c="dimmed" p="md">Loading source viewer…</Text>}><SourceView file={file} target={state.target} comments={currentComments} editor={state.editor} wrap={state.wrap} disabled={state.sending} onBegin={view.onBegin} onDraft={view.onDraft} onSave={view.onSave} onCancel={view.onCancel} onEdit={view.onEdit} onDelete={view.onRemove}/></Suspense>
            </div>
          </div>
          : <div className="flex flex-1 flex-col items-center justify-center gap-3 p-5 text-(--mantine-color-dimmed)"><IconFile size={28}/><Text size="sm">Open a file to take a look</Text><Text size="xs">Choose a file from the tree.</Text></div>}
      </section>}
    </FileBrowserLayout>
    <ReviewFooter comments={state.comments} stale={view.stale} error={state.error} sending={state.sending} canSend={view.canSend} waiting={view.waiting} onSend={view.onSend} onRemove={view.onRemove}/>
  </div>;
}
