// @vitest-environment jsdom
import { MantineProvider } from "@mantine/core";
import { useState, type ComponentProps, type ReactNode } from "react";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { FileBrowserLayout } from "../FileBrowserLayout.js";

afterEach(cleanup);

function renderLayout({navigation,variant,content}:{navigation:ComponentProps<typeof FileBrowserLayout>["navigation"];variant?:ComponentProps<typeof FileBrowserLayout>["variant"];content?:ReactNode}) {
  function Fixture() {
    const [toolbar,setToolbar]=useState<HTMLDivElement|null>(null);
    return <><div role="group" aria-label="Panel toolbar" ref={setToolbar}/>
      <FileBrowserLayout treeToolbar={toolbar} variant={variant} navigation={navigation}>{()=>content}</FileBrowserLayout>
    </>;
  }
  return render(<MantineProvider><Fixture/></MantineProvider>);
}

it("opens navigation, closes on selection or Escape and returns keyboard focus",()=>{
  renderLayout({navigation:close=><button onClick={close}>Choose file</button>,content:<p>Source stays mounted</p>});
  const toggle=screen.getByRole("button",{name:"Show file tree"});
  const source=screen.getByText("Source stays mounted");

  fireEvent.click(toggle);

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

it("keeps Changes overlay dismissal and focus behavior independent of Files",()=>{
  renderLayout({variant:"changes",navigation:close=><button onClick={close}>Choose change</button>,content:<p>Diff stays mounted</p>});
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
