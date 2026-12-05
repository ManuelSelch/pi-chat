// @vitest-environment jsdom
import { MantineProvider } from "@mantine/core";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { FileBrowserLayout } from "../FileBrowserLayout.js";

afterEach(cleanup);

it("opens navigation, closes on selection or Escape and returns keyboard focus",()=>{
  render(<MantineProvider><FileBrowserLayout navigation={close=><button onClick={close}>Choose file</button>}>
    {toggle=><>{toggle}<p>Source stays mounted</p></>}
  </FileBrowserLayout></MantineProvider>);
  const toggle=screen.getByRole("button",{name:"Toggle file tree"});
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

it("dismisses navigation from the backdrop",()=>{
  render(<MantineProvider><FileBrowserLayout navigation={()=><button>File</button>}>{toggle=>toggle}</FileBrowserLayout></MantineProvider>);
  const toggle=screen.getByRole("button",{name:"Toggle file tree"});

  fireEvent.click(toggle);
  fireEvent.click(screen.getByRole("button",{name:"Close file tree"}));

  expect(toggle.getAttribute("aria-expanded")).toBe("false");
});
