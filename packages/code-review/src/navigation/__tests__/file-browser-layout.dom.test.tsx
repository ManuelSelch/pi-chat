// @vitest-environment jsdom
import { MantineProvider } from "@mantine/core";
import type { ComponentProps, ReactNode } from "react";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { FileBrowserLayout } from "../FileBrowserLayout.js";

afterEach(()=>{cleanup();vi.restoreAllMocks();});

function renderLayout({navigation,content}:{navigation:ComponentProps<typeof FileBrowserLayout>["navigation"];content?:ReactNode}) {
  return render(<MantineProvider><FileBrowserLayout navigation={navigation}>{()=>content}</FileBrowserLayout></MantineProvider>);
}

it("opens navigation, closes on selection or Escape and returns keyboard focus",()=>{
  renderLayout({navigation:close=><button onClick={close}>Choose file</button>,content:<p>Source stays mounted</p>});
  const toggle=screen.getByRole("button",{name:"Show file tree"});
  const source=screen.getByText("Source stays mounted");
  expect(screen.getByRole("group",{name:"File browser"}).contains(toggle)).toBe(true);

  fireEvent.click(toggle);
  expect(screen.getByRole("button",{name:"Hide file tree"})).toBe(toggle);

  expect(toggle.getAttribute("aria-expanded")).toBe("true");
  expect(document.activeElement).toBe(screen.getByRole("button",{name:"Choose file"}));
  fireEvent.click(screen.getByRole("button",{name:"Choose file"}));
  expect(toggle.getAttribute("aria-expanded")).toBe("false");
  expect(document.activeElement).toBe(toggle);

  fireEvent.click(toggle);
  fireEvent.keyDown(screen.getByRole("button",{name:"Choose file"}),{key:"Escape"});

  expect(toggle.getAttribute("aria-expanded")).toBe("false");
  expect(document.activeElement).toBe(toggle);
  expect(screen.getByText("Source stays mounted")).toBe(source);
});

it("returns focus when Escape closes the narrow rail overlay",()=>{
  renderLayout({navigation:close=><button onClick={close}>Choose change</button>,content:<p>Diff stays mounted</p>});
  const toggle=screen.getByRole("button",{name:"Show file tree"});
  const source=screen.getByText("Diff stays mounted");

  fireEvent.click(toggle);

  expect(document.activeElement).toBe(screen.getByRole("button",{name:"Choose change"}));
  fireEvent.keyDown(document.activeElement!,{key:"Escape"});

  expect(toggle.getAttribute("aria-expanded")).toBe("false");
  expect(document.activeElement).toBe(toggle);
  expect(screen.getByText("Diff stays mounted")).toBe(source);
});

it("dismisses navigation from the backdrop",()=>{
  renderLayout({navigation:()=><button>File</button>});
  const toggle=screen.getByRole("button",{name:"Show file tree"});

  fireEvent.click(toggle);
  fireEvent.click(screen.getByRole("button",{name:"Close file tree"}));

  expect(toggle.getAttribute("aria-expanded")).toBe("false");
});

it("shares the dock width and collapsed state when switching explorer layouts",()=>{
  vi.spyOn(HTMLElement.prototype,"getBoundingClientRect").mockImplementation(()=>new DOMRect(0,0,1000,700));
  const files=renderLayout({navigation:()=><nav aria-label="Project files"/>});
  const divider=screen.getByRole("separator",{name:"Resize file tree"});
  const original=divider.getAttribute("aria-valuenow");
  fireEvent.keyDown(divider,{key:"ArrowRight"});
  const width=divider.getAttribute("aria-valuenow");
  expect(width).not.toBe(original);
  fireEvent.click(screen.getByRole("button",{name:"Hide file tree"}));
  files.unmount();

  renderLayout({navigation:()=><nav aria-label="Changed files"/>});
  expect(screen.queryByRole("navigation",{name:"Changed files"})).toBeNull();
  fireEvent.click(screen.getByRole("button",{name:"Show file tree"}));
  const restored=screen.getByRole("separator",{name:"Resize file tree"});
  expect(restored.getAttribute("aria-valuenow")).toBe(width);
  fireEvent.keyDown(restored,{key:"ArrowLeft"});
});
