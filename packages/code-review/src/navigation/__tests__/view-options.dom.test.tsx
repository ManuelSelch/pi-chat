// @vitest-environment jsdom
import { MantineProvider } from "@mantine/core";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, expect, it } from "vitest";
import { ViewOptions } from "../ViewOptions.js";

afterEach(cleanup);

it("toggles wrapping through View options and retains the setting during preview", () => {
  function Viewer({ preview = false }: { preview?: boolean }) {
    const [wrap, setWrap] = useState(true);
    return <MantineProvider env="test"><ViewOptions wrap={wrap} onToggleWrap={()=>setWrap(value=>!value)} previewing={preview}/></MantineProvider>;
  }
  const view = render(<Viewer/>);
  const open = () => fireEvent.click(screen.getByRole("button", { name: "View options" }));
  const option = () => screen.getByRole("menuitemcheckbox", { name: "Wrap long lines" });

  open();
  expect(option().getAttribute("aria-checked")).toBe("true");
  fireEvent.click(option());
  open();
  expect(option().getAttribute("aria-checked")).toBe("false");

  view.rerender(<Viewer preview/>);
  expect((option() as HTMLButtonElement).disabled).toBe(true);
  view.rerender(<Viewer/>);
  expect((option() as HTMLButtonElement).disabled).toBe(false);
  expect(option().getAttribute("aria-checked")).toBe("false");
});
