import { lazy, Suspense, useEffect, useRef } from "react";
import { Button, SegmentedControl, Text } from "@mantine/core";
import { FileIdentity } from "@manuelselch/pi-code-review/navigation";
import type { ChangedFile } from "../../contract.js";
import type { QueryState } from "../hooks/use-remote-query.js";
import { ChangeCounts } from "./ChangeCounts.js";
import { MarkdownModeControl } from "./MarkdownModeControl.js";
import "@manuelselch/pi-code-review/markdown/styles.css";

const MarkdownPreview=lazy(()=>import("@manuelselch/pi-code-review/markdown").then(module=>({default:module.MarkdownPreview})));
export type DocumentSide="before"|"after";
export type LoadDocument=(path:string,side:DocumentSide,signal:AbortSignal)=>Promise<{content:string|null}>;

export function DocumentPreview({file,side,onSide,onDiff,result,onRetry}:{file:ChangedFile;side:DocumentSide;onSide(value:DocumentSide):void;onDiff():void;result:QueryState<{content:string|null}>;onRetry():void}) {
  const region=useRef<HTMLElement>(null);
  useEffect(()=>{region.current?.querySelector<HTMLInputElement>('input[value="preview"]')?.focus();},[]);
  // Insets mirror the diff panels (CodeView px-3 / layout paddingTop) so mode controls do not jump.
  return <section ref={region} aria-label={"Markdown preview for "+file.path} className="flex min-h-0 min-w-0 flex-1 flex-col px-3 pt-4 @max-[400px]/file-browser:px-2">
    <header className="rounded-t-md border-b border-(--mantine-color-default-border) bg-(--mantine-color-default)">
      <div className="flex min-h-[37px] items-center gap-2 px-2.5">
        <div className="min-w-0 flex-1 pl-[22px]"><FileIdentity path={file.path}/></div>
        <ChangeCounts added={file.added} removed={file.removed}/>
        <MarkdownModeControl mode="preview" onChange={value=>{if(value==="diff") onDiff();}}/>
      </div>
      {file.oldPath && <div className="-mt-1 truncate px-2.5 pb-1.5 pl-8 text-[11px] text-(--mantine-color-dimmed)">From {file.oldPath}</div>}
    </header>
    <div className="flex shrink-0 items-center justify-between gap-3 border-b border-(--mantine-color-default-border) px-3 py-2">
      <SegmentedControl aria-label="Document revision" size="xs" value={side} onChange={value=>onSide(value as DocumentSide)} data={[{value:"before",label:"Before"},{value:"after",label:"After"}]}/>
      <Text size="xs" c="dimmed">Complete document</Text>
    </div>
    <div className="min-h-0 flex-1 overflow-auto overscroll-contain">
      {result.status==="loading" ? <Text role="status" size="xs" c="dimmed" className="p-6">Loading document…</Text> :
        result.status==="error" ? <div className="flex flex-col items-center gap-3 p-6 text-center"><Text role="alert" size="xs" c="dimmed">{result.message}</Text><Button size="xs" variant="default" onClick={onRetry}>Retry</Button></div> :
          result.value.content===null ? <div className="flex flex-col items-center gap-3 p-10 text-center"><Text role="status" size="sm" c="dimmed">{side==="before" ? "File did not exist before this change." : "File deleted in this change."}</Text><Button size="xs" variant="default" onClick={()=>onSide(side==="before" ? "after" : "before")}>View {side==="before" ? "After" : "Before"}</Button></div> :
            <Suspense fallback={<Text role="status" size="xs" c="dimmed" className="p-6">Loading Markdown renderer…</Text>}><MarkdownPreview content={result.value.content}/></Suspense>}
    </div>
    <Text size="xs" c="dimmed" className="shrink-0 border-t border-(--mantine-color-default-border) px-3 py-2">Add comments in Diff</Text>
  </section>;
}
