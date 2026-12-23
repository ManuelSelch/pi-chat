import { Component, useEffect, useMemo, useRef, type ReactNode } from "react";
import { CodeView, WorkerPoolContextProvider, type CodeViewHandle, type CodeViewAnnotationArgs, type CodeViewFileItem, type CodeViewReactOptions } from "@pierre/diffs/react";
import { ReviewComment } from "@manuelselch/pi-code-review/comments";
import { diffCSS, diffTheme, poolOptions, highlighterOptions } from "@manuelselch/pi-code-review/rendering";
import { fileLineCount } from "../../domain/file-lines.js";
import type { FileSnapshot } from "../../contract.js";
import type { FileComment, CommentEditor } from "../../domain/review.js";

export interface SourceProps {
  file:FileSnapshot; comments:FileComment[]; editor:CommentEditor|null; wrap:boolean; disabled:boolean;
  target?:{line:number;endLine?:number;revision:number}|null;
  onBegin(line:number):void; onDraft(body:string):void; onSave():void; onCancel():void; onEdit(id:string):void; onDelete(id:string):void;
}
function Comment({comment,props}:{comment:FileComment;props:SourceProps}) {
  return <ReviewComment comment={comment} editor={props.editor} disabled={props.disabled || (!!props.editor && props.editor.id!==comment.id)} onDraft={props.onDraft} onSave={props.onSave} onCancel={props.onCancel} onEdit={()=>props.onEdit(comment.id)} onDelete={()=>props.onDelete(comment.id)}/>;
}
function sourceLines(content:string) {
  const lines:string[]=[];
  let start=0;
  for (let end=content.indexOf("\n");end!==-1;end=content.indexOf("\n",start)) {
    lines.push(content.slice(start,end+1));
    start=end+1;
  }
  if (start<content.length) lines.push(content.slice(start));
  return lines.length ? lines : [""];
}
function targetError(props:SourceProps) {
  const target=props.target;
  if (!target) return null;
  const end=target.endLine ?? target.line;
  const count=fileLineCount(props.file.content);
  if (Number.isInteger(target.line) && Number.isInteger(end) && target.line>=1 && end>=target.line && end<=count) return null;
  return `Requested line range ${target.line}–${end} is outside the available lines (1–${count}) for ${props.file.path}.`;
}
function TargetError({error}:{error:string|null}) {
  return error ? <div role="alert" className="px-3 py-1 text-xs text-(--mantine-color-error)">{error}</div> : null;
}
function PlainSource(props:SourceProps) {
  const lineRef=useRef<HTMLSpanElement>(null);
  const error=targetError(props);
  const {line,endLine,revision}=props.target ?? {};
  useEffect(()=>{
    if (line!=null && !error) lineRef.current?.scrollIntoView({block:"center"});
  },[line,endLine,revision,props.file.path,props.file.content,error]);
  const lines=useMemo(()=>sourceLines(props.file.content),[props.file.content]);
  return <div role="region" aria-label={"Source for "+props.file.path} className="min-h-0 flex-1 overflow-auto">
    <div role="status" className="px-3 py-1 text-xs text-(--mantine-color-dimmed)">Syntax renderer unavailable; showing complete plain text.</div>
    <TargetError error={error}/>
    <pre className={props.wrap ? "m-0 whitespace-pre-wrap break-all p-3 text-xs" : "m-0 whitespace-pre p-3 text-xs"}><code data-files-selection>{lines.map((text,index)=>{
      const number=index+1;
      const selected=!error && line!=null && number>=line && number<=(endLine ?? line);
      return <span key={number} ref={number===line ? lineRef : undefined} data-line-number={number} data-target-line={selected || undefined}
        className={"block min-h-[1lh] before:mr-3 before:inline-block before:w-10 before:select-none before:text-right before:text-(--mantine-color-dimmed) before:content-[attr(data-line-number)]"+(selected ? " bg-(--mantine-color-blue-light)" : "")}>{text}</span>;
    })}</code></pre>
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
  const codeView=useRef<CodeViewHandle<FileComment,undefined>>(null);
  const hadTarget=useRef(false);
  const error=targetError(props);
  const {line,endLine,revision:targetRevision}=props.target ?? {};
  useEffect(()=>{
    if (line!=null && !error) {
      codeView.current?.setSelectedLines({id:props.file.path,range:{start:line,end:endLine ?? line}});
      codeView.current?.scrollTo({type:"line",id:props.file.path,lineNumber:line,align:"center"});
    } else if (hadTarget.current) codeView.current?.setSelectedLines(null);
    hadTarget.current=line!=null;
  },[line,endLine,targetRevision,props.file.path,props.file.content,error]);
  const items=useMemo<CodeViewFileItem<FileComment>[]>(()=>[{
    type:"file",id:props.file.path,version:++revision.current,
    file:{name:props.file.path,contents:props.file.content,cacheKey:props.file.path+":"+props.file.hash,
      ...(props.file.content.length>128_000 || props.file.content.split("\n").length>2000 ? {lang:"text" as const} : {})},
    annotations:props.comments.map(comment=>({lineNumber:comment.line,metadata:comment})),
  }],[props.file,props.comments]);
  const {wrap,disabled,onBegin}=props;
  const options=useMemo<CodeViewReactOptions<FileComment,undefined>>(()=>({
    theme:diffTheme,themeType:"dark",overflow:wrap ? "wrap" : "scroll",unsafeCSS:diffCSS,
    tokenizeMaxLength:128_000,tokenizeMaxLineLength:4096,
    enableLineSelection:true,enableGutterUtility:!disabled,disableFileHeader:true,
    onGutterUtilityClick:range=>onBegin(range.start),
    onLineEnter:line=>{(line.lineElement.getRootNode() as ShadowRoot).querySelector("[data-utility-button]")?.setAttribute("aria-label","Add line comment");},
    layout:{paddingTop:0,paddingBottom:8,gap:0},itemMetrics:{lineHeight:24},
  }),[wrap,disabled,onBegin]);
  return <div role="region" aria-label={"Source for "+props.file.path} className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"><TargetError error={error}/><CodeView<FileComment> ref={codeView} items={items} options={options} className="h-full min-h-0 overflow-auto overscroll-contain bg-(--mantine-color-body)"
    renderAnnotation={(...args:CodeViewAnnotationArgs<FileComment>)=><Comment comment={args[0].metadata} props={props}/>}/></div>;
}
