// @vitest-environment jsdom
import { createContext, useContext, useState, type ReactNode } from "react";
import { MantineProvider } from "@mantine/core";
import { cleanup, fireEvent, render, screen, within, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { PluginUI } from "@manuelselch/pi-sdk/plugins";
import { PluginProvider, usePluginCommands } from "../../plugins/PluginProvider.js";
import { host } from "../../plugins/__test__/plugin-fixture.js";
import { OverlayController, useOverlays } from "../OverlayController.js";
import { WorkspaceNavigationContainer } from "../WorkspaceNavigationContainer.js";

const State = createContext({ opened: false, setOpened: (_opened: boolean) => {} });
const ui: PluginUI<ReactNode> = {
  Provider({ children }) {
    const [opened, setOpened] = useState(false);
    return <State.Provider value={{ opened, setOpened }}>{children}</State.Provider>;
  },
  commands: [{ id: "synthetic", name: "Synthetic", description: "Fallback", placements: ["menus"], useAction() {
    const state = useContext(State);
    return { run: () => state.setOpened(true), keywords: ["workspace"], context: { repository: "repo", branch: "topic", detail: state.opened ? "Open" : "Ready" } };
  } }],
  useWorkspace() {
    const state = useContext(State);
    return state.opened ? { title: "Synthetic workspace", onClose: () => state.setOpened(false) } : null;
  },
  Workspace() { return <><div>{useContext(State).opened ? "Provider bound content" : "Wrong provider"}</div><input data-autofocus autoFocus aria-label="Synthetic form" /></>; },
};
function Navigation() {
  const overlays = useOverlays();
  const commands = usePluginCommands("menus");
  const [query, setQuery] = useState("");
  return <>
    <button onClick={() => overlays.open("quickOpen")}>Open search</button>
    <WorkspaceNavigationContainer settings={null} search={<>
      <input data-autofocus aria-label="Search" value={query} onChange={event => setQuery(event.currentTarget.value)} />
      <button onClick={() => { commands[0]!.run(); overlays.close("quickOpen"); }}>Run command</button>
      <span>{commands[0]?.context?.detail}</span>
    </>} />
  </>;
}
afterEach(cleanup);
it("refreshes contextual command availability on each search opening, not on unrelated publication", async () => {
  const refresh = vi.fn();
  const plugin = { ...ui, useRefreshCommands: () => refresh };
  render(<MantineProvider><PluginProvider host={host} plugins={[{ id: "synthetic", ui: plugin }]}><OverlayController><Navigation /></OverlayController></PluginProvider></MantineProvider>);
  expect(refresh).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("Open search"));
  expect(refresh).toHaveBeenCalledOnce();
  fireEvent.click(await screen.findByText("Run command"));
  expect(refresh).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByRole("button", { name: "Back to quick switcher" }));
  expect(refresh).toHaveBeenCalledTimes(2);
});

it("keeps one provider-bound workspace after command dismissal and restores mounted search on Back", async () => {
  render(<MantineProvider><PluginProvider host={host} plugins={[{ id: "synthetic", ui }]}><OverlayController><Navigation /></OverlayController></PluginProvider></MantineProvider>);
  fireEvent.click(screen.getByText("Open search"));
  const dialog = await screen.findByRole("dialog", { name: "Quick switcher" });
  const input = within(dialog).getByRole("textbox", { name: "Search" });
  fireEvent.change(input, { target: { value: "/ workspace" } });
  fireEvent.click(screen.getByText("Run command"));
  expect(screen.getByRole("dialog", { name: "Synthetic workspace" })).toBe(dialog);
  expect(screen.getAllByRole("dialog")).toHaveLength(1);
  expect(screen.getByText("Provider bound content")).toBeTruthy();
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("textbox", { name: "Synthetic form" })));
  expect(screen.getByText("Open")).toBeTruthy();
  expect(screen.queryByRole("textbox", { name: "Search" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Back to quick switcher" }));
  expect(within(dialog).getByRole("textbox", { name: "Search" })).toBe(input);
  expect((input as HTMLInputElement).value).toBe("/ workspace");
  expect(screen.getByText("Ready")).toBeTruthy();
});
it("dismisses a suspended plugin workspace so re-enabling does not reopen it", async () => {
  const view = (active: boolean) => <MantineProvider><PluginProvider host={host} plugins={[{ id: "synthetic", ui, active }]}><OverlayController><Navigation /></OverlayController></PluginProvider></MantineProvider>;
  const rendered = render(view(true));
  fireEvent.click(screen.getByText("Open search"));
  fireEvent.click(await screen.findByText("Run command"));
  expect(screen.getByRole("dialog", { name: "Synthetic workspace" })).toBeTruthy();

  rendered.rerender(view(false));
  rendered.rerender(view(true));

  expect(screen.queryByRole("dialog", { name: "Synthetic workspace" })).toBeNull();
});
