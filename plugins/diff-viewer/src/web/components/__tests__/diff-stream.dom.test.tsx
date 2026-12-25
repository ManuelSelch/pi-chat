// @vitest-environment jsdom
import { useState, type ReactNode } from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MantineProvider } from "@mantine/core";
import { afterEach, expect, it, vi } from "vitest";
import type { CodeViewProps, CodeViewHandle } from "@pierre/diffs/react";
import type { ReviewComment } from "../../../domain/review.js";
import { DiffStream } from "../DiffStream.js";
import type { ChangedFile } from "../../../contract.js";
import type { ReviewActions } from "../../hooks/use-review.js";

const {scrollTo,clearSelectedLines,received}=vi.hoisted(()=>({scrollTo:vi.fn(),clearSelectedLines:vi.fn(),received:vi.fn()}));
vi.mock("@pierre/diffs/react",()=>({
  WorkerPoolContextProvider:({children}:{children:ReactNode})=>children,
  // Adapter-only tests. Real virtualized DOM, workers and geometry are verified by browser scenarios.
  CodeView:(props:CodeViewProps<ReviewComment,undefined> & {ref:{current:Partial<CodeViewHandle<ReviewComment,undefined>>}})=>{
    props.ref.current={scrollTo,clearSelectedLines};
    received(props);
    return <div>{props.items?.map(item=><div key={item.id}>{props.renderCustomHeader?.(item)}</div>)}</div>;
  },
}));
const files:ChangedFile[]=["first.ts","last.ts"].map(path=>({path,status:"M",patch:"@@ -1 +1 @@\n-old\n+new\n",binary:false,added:1,removed:1}));
afterEach(()=>{cleanup();vi.clearAllMocks();});
it("uses the multi-file virtualized surface and navigates without replacing its items",()=>{
  render(<MantineProvider><DiffStream organization="categories" onOrganizationChange={vi.fn()} files={files}/></MantineProvider>);
  fireEvent.click(screen.getByRole("button",{name:"last.ts"}));
  expect(scrollTo).toHaveBeenCalledWith({type:"item",id:"last.ts",align:"start",behavior:"instant"});
  expect(screen.getByRole("button",{name:"last.ts"}).getAttribute("aria-pressed")).toBe("true");
  const props=received.mock.calls.at(-1)![0] as CodeViewProps<ReviewComment,undefined>;
  expect(props.items?.map(item=>item.id)).toEqual(["first.ts","last.ts"]);
  expect(props.options?.overflow).toBe("wrap");
});
it("shows each filename only in its diff header outside the file tree",()=>{
  function ViewerWithToolbar() {
    const [toolbar,setToolbar]=useState<HTMLDivElement|null>(null);
    return <><div role="group" aria-label="Changes toolbar" ref={setToolbar}/>
      <DiffStream organization="categories" onOrganizationChange={vi.fn()} files={files} treeToolbar={toolbar}/>
    </>;
  }
  const {container}=render(<MantineProvider><ViewerWithToolbar/></MantineProvider>);
  const navigation=screen.getByRole("navigation",{name:"Changed files"});
  const filenames=screen.getAllByText("first.ts").filter(node=>!navigation.contains(node));

  expect(filenames).toHaveLength(1);
  expect(container.querySelector("[data-diff-file='first.ts']")?.contains(filenames[0]!)).toBe(true);
  const toggle=within(screen.getByRole("group",{name:"Changes toolbar"})).getByRole("button",{name:"Show file tree"});
  fireEvent.click(toggle);
  expect(toggle.getAttribute("aria-expanded")).toBe("true");

  fireEvent.click(within(navigation).getByRole("button",{name:"last.ts"}));

  expect(toggle.getAttribute("aria-expanded")).toBe("false");
  expect(scrollTo).toHaveBeenCalledWith({type:"item",id:"last.ts",align:"start",behavior:"instant"});
});
it("publishes versioned collapsed state and preserves deleted counts",()=>{
  render(<MantineProvider><DiffStream organization="categories" onOrganizationChange={vi.fn()} files={[{...files[0]!,status:"D"}]}/></MantineProvider>);
  let props=received.mock.calls.at(-1)![0] as CodeViewProps<ReviewComment,undefined>;
  const firstVersion=props.items?.[0]?.version;
  expect(props.items?.[0]?.collapsed).toBe(true);
  expect(screen.getByRole("button",{name:"Expand first.ts"}).parentElement?.textContent).toContain("−1");

  fireEvent.click(screen.getByRole("button",{name:"Expand first.ts"}));

  props=received.mock.calls.at(-1)![0] as CodeViewProps<ReviewComment,undefined>;
  expect(props.items?.[0]?.collapsed).toBe(false);
  expect(props.items?.[0]?.version).toBeGreaterThan(firstVersion!);
});
it("separates virtualized file panels and keeps commenting in the gutter, not the header",()=>{
  const begin = vi.fn();
  const review:ReviewActions = {enabled:true,state:{comments:[],editor:null,sending:false,error:null},stale:[],canSend:false,waitingForIdle:false,
    begin,cancel:vi.fn(),send:vi.fn(),edit:vi.fn(),draft:vi.fn(),save:vi.fn(),remove:vi.fn()};
  render(<MantineProvider><DiffStream organization="categories" onOrganizationChange={vi.fn()} files={files} review={review}/></MantineProvider>);
  const props = received.mock.calls.at(-1)![0] as CodeViewProps<ReviewComment,undefined>;

  expect(props.options?.layout).toEqual({paddingTop:16,paddingBottom:20,gap:20});
  expect(props.options?.stickyHeaders).toBe(true);
  expect(props.options?.itemMetrics?.diffHeaderHeight).toBe(38);
  expect(props.options?.enableGutterUtility).toBe(true);
  expect(screen.queryByRole("button",{name:"Comment on first.ts"})).toBeNull();
  expect(screen.getByRole("button",{name:"Collapse first.ts"})).toBeTruthy();
});

it("changes wrapping without rebuilding parsed file metadata",()=>{
  const view=render(<MantineProvider><DiffStream organization="categories" onOrganizationChange={vi.fn()} files={files}/></MantineProvider>);
  const original=(received.mock.calls.at(-1)![0] as CodeViewProps<ReviewComment,undefined>).items?.[0];
  view.rerender(<MantineProvider><DiffStream organization="categories" onOrganizationChange={vi.fn()} files={files} wrap={false}/></MantineProvider>);
  const props=received.mock.calls.at(-1)![0] as CodeViewProps<ReviewComment,undefined>;
  expect(props.options?.overflow).toBe("scroll");
  expect(props.items?.[0]).toBe(original);
});
it("keeps explicit binary and metadata placeholders",()=>{
  render(<MantineProvider><DiffStream organization="categories" onOrganizationChange={vi.fn()} files={[{...files[0]!,binary:true},{...files[1]!,patch:"old mode 100644\nnew mode 100755"}]}/></MantineProvider>);
  expect(screen.getByText("Binary file changed. No text diff available.")).toBeTruthy();
  expect(screen.getByText("File metadata changed.")).toBeTruthy();
});
