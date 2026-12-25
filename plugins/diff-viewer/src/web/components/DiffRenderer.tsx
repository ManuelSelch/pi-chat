import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref } from "react";
import { CodeView, WorkerPoolContextProvider, type CodeViewHandle, type CodeViewItem, type CodeViewReactOptions, type CodeViewAnnotationArgs } from "@pierre/diffs/react";
import { Text } from "@mantine/core";
import type { ChangedFile } from "../../contract.js";
import type { ReviewComment as Comment } from "../../domain/review.js";
import type { ReviewActions } from "../hooks/use-review.js";
import { prepareFile } from "../lib/diff-items.js";
import { diffCSS, diffTheme, poolOptions, highlighterOptions } from "@manuelselch/pi-code-review/rendering";
import { DiffFileHeader } from "./DiffFileHeader.js";
import { ReviewComment } from "@manuelselch/pi-code-review/comments";
import { DiffRendererBoundary } from "./DiffRendererBoundary.js";
import { DocumentPreviewContainer } from "./DocumentPreviewContainer.js";
import type { LoadDocument } from "./DocumentPreview.js";

export interface DiffRendererHandle { choose(path:string):void; resetScroll():void }
export interface DiffRendererProps {
  ref:Ref<DiffRendererHandle>;
  files:ChangedFile[]; visibleFiles:ChangedFile[]; active:string; onSelect(path:string):void;
  wrap?:boolean; review?:ReviewActions; loadDocument?:LoadDocument; onPreviewingChange?(previewing:boolean):void;
}

export function DiffRenderer(props:DiffRendererProps) {
  return <DiffRendererBoundary files={props.files}><WorkerPoolContextProvider poolOptions={poolOptions} highlighterOptions={highlighterOptions}><DiffRendererContent {...props}/></WorkerPoolContextProvider></DiffRendererBoundary>;
}
function DiffRendererContent({ref,files,visibleFiles,active,onSelect,wrap=true,review,loadDocument,onPreviewingChange}:DiffRendererProps) {
  const viewer=useRef<CodeViewHandle<Comment,undefined>>(null);
  const clicked=useRef(false);
  const surface=useRef<HTMLDivElement>(null);
  const returnFocus=useRef<string|null>(null);
  const [collapsed,setCollapsed]=useState<Record<string,boolean>>({});
  const [mode,setMode]=useState<"diff"|"preview">("diff");
  const entries=useMemo(()=>files.map(prepareFile),[files]);
  const visibleEntries=useMemo(()=>{
    const paths=new Set(visibleFiles.map(file=>file.path));
    return entries.filter(entry=>paths.has(entry.file.path));
  },[entries,visibleFiles]);
  useImperativeHandle(ref,()=>({
    choose(path) {
      clicked.current=true;
      if(!/\.(?:md|markdown)$/i.test(path)) setMode("diff");
      viewer.current?.scrollTo({type:"item",id:path,align:"start",behavior:"instant"});
    },
    resetScroll() {
      clicked.current=false;
      viewer.current?.scrollTo({type:"position",position:0,behavior:"instant"});
    },
  }),[]);
  const comments = review?.state.comments;
  const stale = review?.stale;
  const revision = useRef(0);
  const items = useMemo<CodeViewItem<Comment>[]>(()=>{
    const version = ++revision.current;
    return visibleEntries.map(({file,diff,placeholder})=>({
      type:"diff",id:file.path,fileDiff:diff,version,
      collapsed:!!placeholder || (collapsed[file.path] ?? file.status==="D"),
      annotations:comments?.filter(comment=>comment.path===file.path && !stale?.some(old=>old.id===comment.id)).map(comment=>({side:comment.side,lineNumber:comment.line,metadata:comment})),
    }));
  },[visibleEntries,collapsed,comments,stale]);
  const canComment = review?.enabled && !review.state.sending;
  const begin = review?.begin;
  const options = useMemo<CodeViewReactOptions<Comment,undefined>>(()=>({
    diffStyle:"unified",theme:diffTheme,themeType:"dark",overflow:wrap ? "wrap" : "scroll",
    tokenizeMaxLength:128_000,tokenizeMaxLineLength:4096,
    enableLineSelection:true,enableGutterUtility:!!canComment,stickyHeaders:true,
    layout:{paddingTop:16,paddingBottom:20,gap:20},itemMetrics:{lineHeight:24,diffHeaderHeight:38},
    ...(canComment ? {onGutterUtilityClick:(range,context)=>begin?.(context.item.id,range.side ?? "additions",range.start)} : {}),
    onPostRender:(node,_instance,_phase,context)=>{node.setAttribute("role","region");node.setAttribute("aria-label","Diff for "+context.item.id);},
    onLineEnter:line=>{(line.lineElement.getRootNode() as ShadowRoot).querySelector("[data-utility-button]")?.setAttribute("aria-label","Add line comment");},
    // Square top corners keep scrolled content from showing through sticky headers.
    unsafeCSS:diffCSS+`\n:host { outline:1px solid var(--mantine-color-default-border); border-radius:0 0 6px 6px; }\n[data-diffs-header] { border-radius:0; }\n`,
  }),[wrap,canComment,begin]);
  const complete = useCallback((action:()=>void)=>{action();viewer.current?.clearSelectedLines();},[]);

  const previewFile=mode==="preview" ? visibleFiles.find(file=>file.path===active && !file.binary && /\.(?:md|markdown)$/i.test(file.path)) : undefined;
  const preview=previewFile && loadDocument;
  const showDiff=()=>{returnFocus.current=active;setMode("diff");};
  useEffect(()=>{onPreviewingChange?.(!!preview);return ()=>{onPreviewingChange?.(false);};},[preview,onPreviewingChange]);
  useEffect(()=>{
    if(mode!=="diff" || !returnFocus.current) return;
    const header=Array.from(surface.current?.querySelectorAll<HTMLElement>("[data-diff-file]") ?? []).find(node=>node.dataset.diffFile===returnFocus.current);
    header?.querySelector<HTMLInputElement>('input[value="diff"]')?.focus();
    returnFocus.current=null;
  },[mode]);

  return <div ref={surface} className="relative flex min-h-0 min-w-0 flex-1 flex-col">
    {preview && <DocumentPreviewContainer file={previewFile} loadDocument={loadDocument} onDiff={showDiff}/>}
    <div role="region" aria-label="All file diffs" aria-hidden={!!preview} inert={!!preview} className={preview ? "invisible absolute inset-0 overflow-hidden" : "min-h-0 min-w-0 flex-1 overflow-hidden"}
      onWheel={()=>{clicked.current=false;}} onTouchMove={()=>{clicked.current=false;}} onPointerDown={()=>{clicked.current=false;}}
      onKeyDown={event=>{if(["ArrowUp","ArrowDown","PageUp","PageDown","Home","End"," "].includes(event.key)) clicked.current=false;}}>
      {!visibleFiles.length ? <Text role="status" size="xs" c="dimmed" className="p-6 text-center">No matching diffs</Text> : <CodeView<Comment> ref={viewer} className="h-full min-h-0 overflow-auto overscroll-contain bg-(--pi-sidebar-bg) px-3 @max-[400px]/file-browser:px-2" items={items} options={options}
        onScroll={(_top,instance)=>{
          if (clicked.current || instance.getScrollHeight()<=instance.getHeight()) return;
          const anchor = instance.getScrollAnchor(instance.getScrollTop());
          if(anchor) onSelect(anchor.id);
        }}
        renderCustomHeader={item=>{
          const entry=entries.find(entry=>entry.file.path===item.id)!;
          const closed=collapsed[item.id] ?? entry.file.status==="D";
          return <DiffFileHeader entry={entry} collapsed={closed}
            onToggle={()=>setCollapsed(current=>({...current,[item.id]:!closed}))}
            onPreview={()=>{clicked.current=true;onSelect(item.id);setMode("preview");}}/>;
        }}
        renderAnnotation={(...args:CodeViewAnnotationArgs<Comment>)=>{const annotation=args[0];return review && <ReviewComment comment={annotation.metadata} editor={review.state.editor} disabled={review.state.sending}
          onDraft={review.draft} onSave={()=>complete(review.save)} onCancel={()=>complete(review.cancel)} onEdit={()=>review.edit(annotation.metadata.id)} onDelete={()=>review.remove(annotation.metadata.id)}/>;}}
      />}
    </div>
    </div>;
}
