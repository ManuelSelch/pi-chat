// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { MantineProvider } from "@mantine/core";
import { afterEach, expect, it, vi } from "vitest";
import { DiffFileHeader } from "../DiffFileHeader.js";
import { prepareFile } from "../../lib/diff-items.js";

afterEach(cleanup);
it("offers Preview for Markdown source without replacing the collapse control",()=>{
  const entry=prepareFile({path:"docs/review.md",status:"M",patch:"@@ -1 +1 @@\n-before\n+after\n",binary:false,added:1,removed:1});
  render(<MantineProvider><DiffFileHeader entry={entry} collapsed={false} onToggle={vi.fn()}/></MantineProvider>);

  expect(screen.getByRole("radio",{name:"Preview"})).toBeTruthy();
  expect(screen.getByRole("button",{name:"Collapse docs/review.md"})).toBeTruthy();
});
it("does not offer Markdown preview for source or binary files",()=>{
  const entry=prepareFile({path:"src/main.ts",status:"M",patch:"@@ -1 +1 @@\n-before\n+after\n",binary:false,added:1,removed:1});
  render(<MantineProvider><DiffFileHeader entry={entry} collapsed={false} onToggle={vi.fn()}/></MantineProvider>);

  expect(screen.queryByRole("radio",{name:"Preview"})).toBeNull();
});
