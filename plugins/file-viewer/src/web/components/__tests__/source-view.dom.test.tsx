// @vitest-environment jsdom
import {useImperativeHandle,type ReactNode} from "react";
import {MantineProvider} from "@mantine/core";
import {render,screen,cleanup} from "@testing-library/react";
import {afterEach,beforeEach,expect,it,vi} from "vitest";
import type {CodeViewProps,CodeViewHandle} from "@pierre/diffs/react";
import {SourceView,type SourceProps} from "../SourceView.js";
import type {FileComment} from "../../../domain/review.js";
const renderer=vi.hoisted(()=>({fail:false,scrollTo:vi.fn(),setSelectedLines:vi.fn(),options:null as unknown,selectedLines:undefined as unknown}));
vi.mock("@pierre/diffs/react",()=>({
  WorkerPoolContextProvider:({children}:{children:ReactNode})=>children,
  CodeView:(props:CodeViewProps<FileComment,undefined>&{ref?:React.Ref<CodeViewHandle<FileComment,undefined>>})=>{
    useImperativeHandle(props.ref,()=>({scrollTo:renderer.scrollTo,setSelectedLines:renderer.setSelectedLines}) as unknown as CodeViewHandle<FileComment,undefined>);
    renderer.options=props.options;
    renderer.selectedLines=props.selectedLines;
    if(renderer.fail) throw new Error("Renderer failed");
    return <div data-testid="code-view"/>;
  },
}));
let props:SourceProps;
let scrollIntoView:ReturnType<typeof vi.fn>;
beforeEach(()=>{
  renderer.fail=false;
  renderer.scrollTo.mockReset();
  renderer.setSelectedLines.mockReset();
  scrollIntoView=vi.fn();
  Object.defineProperty(HTMLElement.prototype,"scrollIntoView",{configurable:true,value:scrollIntoView});
  props={file:{path:"file.ts",content:"first\nsecond\nthird\nfourth",hash:"hash"},comments:[],editor:null,wrap:true,disabled:false,onBegin:vi.fn(),onDraft:vi.fn(),onSave:vi.fn(),onCancel:vi.fn(),onEdit:vi.fn(),onDelete:vi.fn()};
});
afterEach(()=>{cleanup();vi.restoreAllMocks();});
function view(){return <MantineProvider><SourceView {...props}/></MantineProvider>;}
function fallback(){renderer.fail=true;vi.spyOn(console,"error").mockImplementation(()=>{});}
it.each([
  ["", [""]],
  ["\n", ["\n"]],
  ["\n\n", ["\n","\n"]],
  [" \t\r\n\r\nlast \t\r", [" \t\r\n","\r\n","last \t\r"]],
  ["a\u2028b\u2029c\r", ["a\u2028b\u2029c\r"]],
  ["x".repeat(128_000), ["x".repeat(128_000)]],
])("preserves exact fallback line contents for case %#",(content,lines)=>{
  fallback();
  props={...props,file:{...props.file,content}};
  const {container}=render(view());
  expect(Array.from(container.querySelectorAll("[data-line-number]"),line=>line.textContent)).toEqual(lines);
  expect(container.querySelector("pre")?.textContent).toBe(content);
});
it("scrolls to a target and selects its inclusive range through the public handle",()=>{
  props.target={line:2,endLine:3,revision:1};
  render(view());

  expect(renderer.scrollTo).toHaveBeenLastCalledWith({type:"line",id:"file.ts",lineNumber:2,align:"center"});
  expect(renderer.setSelectedLines).toHaveBeenLastCalledWith({id:"file.ts",range:{start:2,end:3}});
});
it("reapplies single-line targets on revision, path and content changes, not unrelated renders",()=>{
  props.target={line:2,revision:1};
  const mounted=render(view());
  expect(renderer.setSelectedLines).toHaveBeenLastCalledWith({id:"file.ts",range:{start:2,end:2}});
  props={...props,comments:[]};
  mounted.rerender(view());
  expect(renderer.scrollTo).toHaveBeenCalledTimes(1);

  props={...props,target:{line:2,revision:2}};
  mounted.rerender(view());
  expect(renderer.scrollTo).toHaveBeenCalledTimes(2);
  props={...props,file:{...props.file,content:"changed\nsecond\nthird"}};
  mounted.rerender(view());
  expect(renderer.scrollTo).toHaveBeenCalledTimes(3);
  props={...props,file:{...props.file,path:"other.ts"}};
  mounted.rerender(view());
  expect(renderer.scrollTo).toHaveBeenLastCalledWith({type:"line",id:"other.ts",lineNumber:2,align:"center"});
});
it("leaves user selection uncontrolled without a target and clears it only when the target clears",()=>{
  const mounted=render(view());
  expect(renderer.selectedLines).toBeUndefined();
  expect(renderer.setSelectedLines).not.toHaveBeenCalled();
  expect(renderer.scrollTo).not.toHaveBeenCalled();
  const options=renderer.options as {enableLineSelection:boolean;onGutterUtilityClick:(range:{start:number})=>void};
  expect(options.enableLineSelection).toBe(true);
  options.onGutterUtilityClick({start:3});
  expect(props.onBegin).toHaveBeenCalledWith(3);

  props={...props,target:{line:2,revision:1}};
  mounted.rerender(view());
  props={...props,target:null};
  mounted.rerender(view());
  expect(renderer.setSelectedLines).toHaveBeenLastCalledWith(null);
  const calls=renderer.setSelectedLines.mock.calls.length;
  props={...props,comments:[]};
  mounted.rerender(view());
  expect(renderer.setSelectedLines).toHaveBeenCalledTimes(calls);
});
it.each([{line:0},{line:5},{line:2,endLine:5},{line:3,endLine:2},{line:1.5},{line:1,endLine:NaN}])("shows an inline error for invalid target %j without scrolling",target=>{
  props.target={...target,revision:1};
  render(view());

  expect(screen.getByRole("alert").textContent).toContain("outside");
  expect(renderer.scrollTo).not.toHaveBeenCalled();
});
it("falls back to complete safe plain text with numbered individual lines and comments",()=>{
  fallback();
  const content='<script>unsafe()</script>\n'+"line\n".repeat(5000)+"last line\n";
  props={...props,file:{...props.file,content},comments:[{id:"one",path:"file.ts",line:1,hash:"hash",excerpt:"code",body:"Keep this comment"}]};
  const {container}=render(view());

  expect(screen.getByRole("status").textContent).toContain("plain text");
  expect(container.querySelector("pre")?.textContent).toBe(content);
  expect(container.querySelector("script")).toBeNull();
  expect(screen.getByText("Keep this comment")).toBeTruthy();
  expect(container.querySelectorAll("[data-line-number]")).toHaveLength(content.split("\n").length-1);
  expect(container.querySelector('[data-line-number="5002"]')).not.toBeNull();
});
it("scrolls and highlights the plain target range again for a new revision and clears the highlight",()=>{
  fallback();
  props.target={line:2,endLine:3,revision:1};
  const mounted=render(view());
  expect(scrollIntoView).toHaveBeenCalledTimes(1);
  expect(scrollIntoView.mock.contexts[0]).toBe(mounted.container.querySelector('[data-line-number="2"]'));
  expect(mounted.container.querySelectorAll('[data-target-line="true"]')).toHaveLength(2);

  props={...props,target:{line:2,endLine:3,revision:2}};
  mounted.rerender(view());
  expect(scrollIntoView).toHaveBeenCalledTimes(2);
  props={...props,target:null};
  mounted.rerender(view());
  expect(mounted.container.querySelectorAll('[data-target-line="true"]')).toHaveLength(0);
});
it("reapplies plain targets on range, content and path changes",()=>{
  fallback();
  props.target={line:2,revision:1};
  const mounted=render(view());

  props={...props,target:{line:3,endLine:4,revision:1}};
  mounted.rerender(view());
  expect(scrollIntoView).toHaveBeenCalledTimes(2);
  expect(mounted.container.querySelectorAll('[data-target-line="true"]')).toHaveLength(2);
  props={...props,file:{...props.file,content:"a\nb\nc\nd\n"}};
  mounted.rerender(view());
  expect(scrollIntoView).toHaveBeenCalledTimes(3);
  props={...props,file:{...props.file,path:"other.ts"}};
  mounted.rerender(view());
  expect(scrollIntoView).toHaveBeenCalledTimes(4);
});
it("clears stale selection and reports targets made invalid by changed content",()=>{
  props.target={line:3,revision:1};
  const mounted=render(view());

  props={...props,file:{...props.file,content:"short"}};
  mounted.rerender(view());
  expect(screen.getByRole("alert").textContent).toContain("outside");
  expect(renderer.setSelectedLines).toHaveBeenLastCalledWith(null);
  expect(renderer.scrollTo).toHaveBeenCalledTimes(1);
});
it("does not invent a targetable line after a trailing newline",()=>{
  props={...props,file:{...props.file,content:"only line\n"},target:{line:2,revision:1}};
  render(view());

  expect(screen.getByRole("alert").textContent).toContain("(1–1)");
  expect(renderer.scrollTo).not.toHaveBeenCalled();
});
it("reports invalid plain targets without scrolling or losing content",()=>{
  fallback();
  props.target={line:99,revision:1};
  const {container}=render(view());

  expect(screen.getByRole("alert").textContent).toContain("outside");
  expect(scrollIntoView).not.toHaveBeenCalled();
  expect(container.querySelector("pre")?.textContent).toBe(props.file.content);
});
