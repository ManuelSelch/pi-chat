// @vitest-environment jsdom
import type {ReactNode} from "react";
import {MantineProvider} from "@mantine/core";
import {render,screen,cleanup} from "@testing-library/react";
import {afterEach,expect,it,vi} from "vitest";
import {SourceView} from "../SourceView.js";
vi.mock("@pierre/diffs/react",()=>({
  WorkerPoolContextProvider:({children}:{children:ReactNode})=>children,
  CodeView:()=>{throw new Error("Renderer failed");},
}));
afterEach(()=>{cleanup();vi.restoreAllMocks();});
it("falls back to complete safe plain text without creating a DOM row per line",()=>{
  vi.spyOn(console,"error").mockImplementation(()=>{});
  const content='<script>unsafe()</script>\n'+"line\n".repeat(5000)+"last line";
  const comment={id:"one",path:"file.ts",line:1,hash:"hash",excerpt:"code",body:"Keep this comment"};
  const {container}=render(<MantineProvider><SourceView file={{path:"file.ts",content,hash:"hash"}} comments={[comment]} editor={null} wrap={true} disabled={false} onBegin={vi.fn()} onDraft={vi.fn()} onSave={vi.fn()} onCancel={vi.fn()} onEdit={vi.fn()} onDelete={vi.fn()}/></MantineProvider>);
  expect(screen.getByRole("status").textContent).toContain("plain text");
  expect(container.querySelector("pre")?.textContent).toBe(content);
  expect(container.querySelector("script")).toBeNull();
  expect(screen.getByText("Keep this comment")).toBeTruthy();
  expect(container.querySelectorAll("pre")).toHaveLength(1);
});
