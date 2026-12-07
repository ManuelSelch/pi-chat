import { lazy, Suspense } from "react";
import { ActionIcon, Button, Group, Text } from "@mantine/core";
import { IconFile, IconMessagePlus, IconRefresh, IconTextWrap } from "@tabler/icons-react";
import { FileBrowserLayout, FileIdentity } from "@manuelselch/pi-code-review/navigation";
import { useFileViewerPanel } from "../hooks/use-file-viewer.js";
import { FileNavigation } from "./FileNavigation.js";
import { ReviewFooter } from "./ReviewFooter.js";
const SourceView=lazy(()=>import("./SourceView.js").then(module=>({default:module.SourceView})));

export function FileViewerContainer() {
  const view=useFileViewerPanel();
  const {state,file,loading}=view;
  if(!view.scope) return <Text size="sm" c="dimmed" p="md">Open a conversation to browse its project.</Text>;
  const error=state.selected && state.errors["file:"+state.selected];
  const currentComments=file ? state.comments.filter(comment=>comment.path===file.path && comment.hash===file.hash) : [];
  return <div className="flex min-h-0 flex-1 flex-col">
    {!view.host.connected && <Text role="status" size="xs" c="dimmed" p="xs">Disconnected. Reconnect to read files or send comments.</Text>}
    <FileBrowserLayout navigation={close=><FileNavigation state={state} organization={view.organization} connected={view.host.connected} onOrganizationChange={view.onOrganizationChange} onScanRetry={view.onScanRetry} onSelect={path=>{view.onSelect(path);close();}} onToggle={view.onToggle} onRetry={view.onRetry}/>}>
      {toggle=><section aria-label="File viewer" className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="flex min-h-[62px] shrink-0 items-center justify-between gap-2 border-b border-(--mantine-color-default-border) bg-(--mantine-color-default) px-3 py-2">
          {toggle}<div className="min-w-0 flex-1">{state.selected ? <FileIdentity path={state.selected}/> : <Text size="xs" c="dimmed">Select a file</Text>}</div>
          <Group gap={3} wrap="nowrap">
            {file && <ActionIcon size="sm" variant="subtle" color="gray" aria-label="Add comment on first line" disabled={state.sending || loading || !!state.editor} onClick={()=>view.onBegin(1)}><IconMessagePlus size={15}/></ActionIcon>}
            <ActionIcon size="sm" variant={state.wrap ? "light" : "subtle"} color="gray" aria-label="Wrap lines" aria-pressed={state.wrap} onClick={view.onWrap}><IconTextWrap size={16}/></ActionIcon>
            <ActionIcon size="sm" variant="subtle" color="gray" aria-label="Refresh files" disabled={state.sending || !view.host.connected || loading} onClick={view.onRefresh}><IconRefresh size={15}/></ActionIcon>
          </Group>
        </div>
        {loading ? <Text role="status" size="xs" c="dimmed" p="md">Loading file…</Text> : error ? <div className="p-4"><Text role="alert" size="xs" c="red">{error}</Text><Button size="compact-xs" variant="subtle" disabled={!view.host.connected} onClick={view.onRefresh}>Retry</Button></div> : file ?
          <Suspense fallback={<Text role="status" size="xs" c="dimmed" p="md">Loading source viewer…</Text>}><SourceView file={file} target={state.target} comments={currentComments} editor={state.editor} wrap={state.wrap} disabled={state.sending} onBegin={view.onBegin} onDraft={view.onDraft} onSave={view.onSave} onCancel={view.onCancel} onEdit={view.onEdit} onDelete={view.onRemove}/></Suspense>
          : <div className="flex flex-1 flex-col items-center justify-center gap-3 p-5 text-(--mantine-color-dimmed)"><IconFile size={28}/><Text size="sm">Open a file to take a look</Text><Text size="xs">Choose a file from the tree.</Text></div>}
      </section>}
    </FileBrowserLayout>
    <ReviewFooter comments={state.comments} stale={view.stale} error={state.error} sending={state.sending} canSend={view.canSend} waiting={view.waiting} onSend={view.onSend} onRemove={view.onRemove}/>
  </div>;
}
