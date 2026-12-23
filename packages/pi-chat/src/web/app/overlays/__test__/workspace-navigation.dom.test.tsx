// @vitest-environment jsdom
import { useState } from "react";
import { MantineProvider } from "@mantine/core";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { OverlayController, useOverlays } from "../OverlayController.js";
import { WorkspaceNavigationContainer } from "../WorkspaceNavigationContainer.js";

afterEach(() => { cleanup(); window.history.replaceState(null, "", "/"); });

function Search() {
  const overlays = useOverlays();
  const [query, setQuery] = useState("");
  return <>
    <input data-autofocus aria-label="Search" value={query} onChange={event => setQuery(event.currentTarget.value)} />
    <button onClick={() => overlays.openSettings("quickOpen")}>Settings result</button>
  </>;
}

function Navigation() {
  const overlays = useOverlays();
  return <>
    <button onClick={() => overlays.open("quickOpen")}>Open search</button>
    <WorkspaceNavigationContainer search={<Search />} />
    {overlays.state.settings && <section aria-label="Settings"><button onClick={overlays.backFromSettings}>Back</button></section>}
  </>;
}

it("leaves the switcher for the Settings page and resumes its existing search on Back", async () => {
  render(<MantineProvider><OverlayController><Navigation /></OverlayController></MantineProvider>);
  fireEvent.click(screen.getByText("Open search"));
  const dialog = await screen.findByRole("dialog", { name: "Quick switcher" });
  const input = within(dialog).getByRole("textbox", { name: "Search" }) as HTMLInputElement;
  fireEvent.change(input, { target: { value: "/set" } });

  fireEvent.click(within(dialog).getByText("Settings result"));

  expect(screen.getByRole("region", { name: "Settings" })).toBeTruthy();
  expect(screen.queryByRole("dialog")).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: "Back" }));

  const restored = await screen.findByRole("dialog", { name: "Quick switcher" });
  expect(within(restored).getByRole("textbox", { name: "Search" })).toBe(input);
  expect(input.value).toBe("/set");
});
