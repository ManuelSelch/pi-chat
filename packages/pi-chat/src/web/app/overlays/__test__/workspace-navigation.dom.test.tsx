// @vitest-environment jsdom
import { useState } from "react";
import { MantineProvider } from "@mantine/core";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { OverlayController, useOverlays } from "../OverlayController.js";
import { WorkspaceNavigationContainer } from "../WorkspaceNavigationContainer.js";

afterEach(cleanup);

function Navigation() {
  const overlays = useOverlays();
  const [query, setQuery] = useState("");
  return <>
    <button onClick={() => overlays.open("quickOpen")}>Open search</button>
    <WorkspaceNavigationContainer search={<>
      <input data-autofocus aria-label="Search" value={query} onChange={event => setQuery(event.currentTarget.value)} />
      <button onClick={() => overlays.openSettings("quickOpen")}>Settings result</button>
    </>} settings={<input aria-label="Endpoint" />} />
  </>;
}

it("swaps views inside the original dialog and focuses the active view", async () => {
  render(<MantineProvider><OverlayController><Navigation /></OverlayController></MantineProvider>);
  fireEvent.click(screen.getByText("Open search"));
  const dialog = await screen.findByRole("dialog", { name: "Quick switcher" });
  const input = within(dialog).getByRole("textbox", { name: "Search" });
  fireEvent.change(input, { target: { value: "/set" } });

  fireEvent.click(within(dialog).getByText("Settings result"));

  expect(screen.getByRole("dialog", { name: "Settings" })).toBe(dialog);
  expect(screen.getAllByRole("dialog")).toHaveLength(1);
  expect(document.activeElement).toBe(within(dialog).getByRole("button", { name: "Close settings" }));
  expect(screen.queryByRole("textbox", { name: "Search" })).toBeNull();

  fireEvent.click(within(dialog).getByRole("button", { name: "Back to quick switcher" }));

  expect(screen.getByRole("dialog", { name: "Quick switcher" })).toBe(dialog);
  expect(within(dialog).getByRole("textbox", { name: "Search" })).toBe(input);
  expect((input as HTMLInputElement).value).toBe("/set");
  expect(document.activeElement).toBe(input);
  expect(screen.queryByRole("textbox", { name: "Endpoint" })).toBeNull();
});
