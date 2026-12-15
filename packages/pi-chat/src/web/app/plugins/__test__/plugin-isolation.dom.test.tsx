// @vitest-environment jsdom
import { MantineProvider } from "@mantine/core";
import { createContext, StrictMode, useContext, useState, type ReactNode } from "react";
import { act, cleanup, fireEvent, render as renderUI, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { PluginUI } from "@manuelselch/pi-sdk/plugins";
import { PluginComposerProvider, PluginMessageImages, PluginOverlayOutlet, PluginProvider, PluginUIOutlet, useComposerContributions, usePluginDraftIds, usePluginDraftPresence, usePluginCommands } from "../PluginProvider.js";
import { host } from "./plugin-fixture.js";

afterEach(cleanup);
const render = (node: ReactNode) => renderUI(node, { wrapper: ({ children }) => <MantineProvider>{children}</MantineProvider> });
const State = createContext<{ draft: boolean; edit(): void } | null>(null);
function useStateFixture() {
  const value = useContext(State);
  if (!value) throw new Error("Missing isolated provider");
  return value;
}
const ui: PluginUI<ReactNode> = {
  Provider({ children }) {
    const [draft, setDraft] = useState(false);
    return <State.Provider value={{ draft, edit: () => setDraft(true) }}>{children}</State.Provider>;
  },
  commands: [{ id: "draft.edit", name: "edit", description: "edit", placements: ["menus"], useAction: () => ({ run: useStateFixture().edit }) }],
  useDraftPresence: id => useStateFixture().draft && id === "background",
  useComposer() {
    const value = useStateFixture();
    return { references: [], hasParts: value.draft, blocked: false, actions: <Action />, attachments: null, acceptFiles: () => false, delivered() {} };
  },
  contributions: [{ id: "draft.settings", placement: "settings.feature-toggles", Component() { return <Action />; } }],
  MessageImages() { return <span>images {String(useStateFixture().draft)}</span>; },
};
function Action() { const value = useStateFixture(); return <button onClick={value.edit}>draft {String(value.draft)}</button>; }
function Shell() {
  const commands = usePluginCommands("menus");
  return <><output>{JSON.stringify({ ids: usePluginDraftIds(), active: usePluginDraftPresence(), commands: commands.length })}</output><PluginUIOutlet placement="settings.feature-toggles" /><PluginOverlayOutlet /></>;
}
function Composer() { const values = useComposerContributions(); return <>{values.map((value, i) => <section key={i}>{value.actions}{String(value.hasParts)}</section>)}</>; }
it("retains background drafts while suspended and restores the same provider", () => {
  let active = true;
  const currentHost = { ...host, activeSessionId: "foreground", sessions: [{ sessionId: "background", status: "idle" as const }] };
  const App = () => <StrictMode><PluginProvider plugins={[{ id: "draft", ui, active }]} host={currentHost}><Shell /></PluginProvider></StrictMode>;
  const view = render(<App />);
  fireEvent.click(screen.getByText("draft false"));
  expect(screen.getByRole("status").textContent).toBe('{"ids":["draft"],"active":false,"commands":1}');
  active = false;
  view.rerender(<App />);
  expect(screen.queryByRole("button")).toBeNull();
  expect(screen.getByRole("status").textContent).toBe('{"ids":["draft"],"active":false,"commands":0}');
  active = true;
  view.rerender(<App />);
  expect(screen.getByText("draft true")).toBeTruthy();
});
it("runs composer hooks and renders composer and message UI inside plugin context", () => {
  render(<StrictMode><PluginProvider plugins={[{ id: "draft", ui }]} host={host}>
    <PluginComposerProvider context={{ sessionId: "background", draftKey: "one", enabled: true }}><Composer /></PluginComposerProvider>
    <PluginMessageImages sessionId="background" messageId="message" images={[]} />
  </PluginProvider></StrictMode>);
  act(() => fireEvent.click(screen.getByText("draft false")));
  expect(screen.getByText("draft true")).toBeTruthy();
  expect(screen.getByText("images true")).toBeTruthy();
});
it("contains contributed render failures and withdraws only the failed activation", () => {
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  const onPluginError = vi.fn();
  const broken: PluginUI<ReactNode> = { Provider: ({ children }) => children, Overlay() { throw new Error("broken contribution"); } };
  try {
    render(<PluginProvider plugins={[{ id: "broken", ui: broken }, { id: "draft", ui }]} host={host} onPluginError={onPluginError}><Shell /></PluginProvider>);
    expect(screen.getByText("draft false")).toBeTruthy();
    expect(onPluginError).toHaveBeenCalledWith("broken");
    expect(screen.getByRole("status").textContent).toContain('"commands":1');
  } finally { error.mockRestore(); }
});
