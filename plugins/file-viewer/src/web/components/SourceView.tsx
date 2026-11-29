import { Component, useMemo, useRef, type ReactNode } from "react";
import { CodeView, WorkerPoolContextProvider, type CodeViewAnnotationArgs, type CodeViewFileItem, type CodeViewReactOptions } from "@pierre/diffs/react";
import { ReviewComment } from "@manuelselch/pi-code-review/comments";
import { diffCSS, diffTheme, poolOptions, highlighterOptions } from "@manuelselch/pi-code-review/rendering";
import type { FileSnapshot } from "../../contract.js";
import type { FileComment, CommentEditor } from "../../domain/review.js";

export interface SourceProps {
  file:FileSnapshot; comments:FileComment[]; editor:CommentEditor|null; wrap:boolean; disabled:boolean;
  onBegin(line:number):void; onDraft(body:string):void; onSave():void; onCancel():void; onEdit(id:string):void; onDelete(id:string):void;
}
function Comment({comment,props}:{comment:FileComment;props:SourceProps}) {
  return <ReviewComment comment={comment} editor={props.editor} disabled={props.disabled || (!!props.editor && props.editor.id!==comment.id)} onDraft={props.onDraft} onSave={props.onSave} onCancel={props.onCancel} onEdit={()=>props.onEdit(comment.id)} onDelete={()=>props.onDelete(comment.id)}/>;
}
function PlainSource(props:SourceProps) {
  return <div role="region" aria-label={"Source for "+props.file.path} className="min-h-0 flex-1 overflow-auto">
    <div role="status" className="px-3 py-1 text-xs text-(--mantine-color-dimmed)">Syntax renderer unavailable; showing complete plain text.</div>
    <pre className={props.wrap ? "m-0 whitespace-pre-wrap break-all p-3 text-xs" : "m-0 whitespace-pre p-3 text-xs"}><code>{props.file.content}</code></pre>
    {props.comments.map(comment=><div key={comment.id}><div className="px-3 text-xs text-(--mantine-color-dimmed)">Line {comment.line}</div><Comment comment={comment} props={props}/></div>)}
  </div>;
}
class RendererBoundary extends Component<{children:ReactNode;fallback:ReactNode},{failed:boolean}> {
  state={failed:false};
  static getDerivedStateFromError() {return {failed:true};}
  render() {return this.state.failed ? this.props.fallback : this.props.children;}
}
export function SourceView(props:SourceProps) {
  return <RendererBoundary key={props.file.path} fallback={<PlainSource {...props}/>}><WorkerPoolContextProvider poolOptions={poolOptions} highlighterOptions={highlighterOptions}><HighlightedSource {...props}/></WorkerPoolContextProvider></RendererBoundary>;
}
function HighlightedSource(props:SourceProps) {
  const revision=useRef(0);
  const items=useMemo<CodeViewFileItem<FileComment>[]>(()=>[{
    type:"file",id:props.file.path,version:++revision.current,
    file:{name:props.file.path,contents:props.file.content,cacheKey:props.file.path+":"+props.file.hash,
      ...(props.file.content.length>128_000 || props.file.content.split("\n").length>2000 ? {lang:"text" as const} : {})},
    annotations:props.comments.map(comment=>({lineNumber:comment.line,metadata:comment})),
  }],[props.file,props.comments]);
  const options=useMemo<CodeViewReactOptions<FileComment,undefined>>(()=>({
    theme:diffTheme,themeType:"dark",overflow:props.wrap ? "wrap" : "scroll",unsafeCSS:diffCSS,
    tokenizeMaxLength:128_000,tokenizeMaxLineLength:4096,
    enableLineSelection:true,enableGutterUtility:!props.disabled,disableFileHeader:true,
    onGutterUtilityClick:range=>props.onBegin(range.start),
    onLineEnter:line=>{(line.lineElement.getRootNode() as ShadowRoot).querySelector("[data-utility-button]")?.setAttribute("aria-label","Add line comment");},
    layout:{paddingTop:0,paddingBottom:8,gap:0},itemMetrics:{lineHeight:24},
  }),[props.wrap,props.disabled,props.onBegin]);
  return <div role="region" aria-label={"Source for "+props.file.path} className="min-h-0 min-w-0 flex-1 overflow-hidden"><CodeView<FileComment> items={items} options={options} className="h-full min-h-0 overflow-auto overscroll-contain bg-(--mantine-color-body)"
    renderAnnotation={(...args:CodeViewAnnotationArgs<FileComment>)=><Comment comment={args[0].metadata} props={props}/>}/></div>;
}
