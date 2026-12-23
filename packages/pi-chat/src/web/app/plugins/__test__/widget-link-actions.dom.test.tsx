// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MantineProvider } from "@mantine/core";
import { browserUI } from "@manuelselch/pi-plugin-browser/web";
import { PluginProvider } from "../PluginProvider.js";
import { SidePanelProvider, SidePanelToggle, PluginSidePanel } from "../SidePanelProvider.js";
import { WidgetPanel } from "../../../features/extensions/widgets/components/WidgetPanel.js";
import { WidgetDisclosureProvider } from "../../../features/extensions/widgets/stores/WidgetDisclosureProvider.js";
import { host } from "./plugin-fixture.js";

afterEach(cleanup);
const url = "http://localhost:5173/frontend";
const link = (destination: string, label = "Frontend") => `\u001b]8;;${destination}\u001b\\${label}\u001b]8;;\u001b\\`;
const sessionHost = { ...host, activeSessionId: "one", sessions: [{ sessionId: "one", status: "idle" as const }, { sessionId: "two", status: "idle" as const }] };
const other = { id: "other", ui: { Provider: ({ children }: { children: React.ReactNode }) => children, contributions: [
  { id: "other.files", placement: "side-panel" as const, label: "Files", Icon: () => null, Component: () => <div>File content</div> },
] } };
function content(sessionId: string | null = "one", browser = true, destination = url) {
  const plugins = browser ? [other, { id: "browser", ui: browserUI }] : [other];
  return <MantineProvider><PluginProvider plugins={plugins} host={{ ...sessionHost, activeSessionId: sessionId }}><SidePanelProvider view={sessionId ? "transcript" : "home"}><WidgetDisclosureProvider>
    <SidePanelToggle/><WidgetPanel widgets={[{ key: "Any widget", lines: [link(destination)], placement: "aboveEditor" }]}/><PluginSidePanel/>
  </WidgetDisclosureProvider></SidePanelProvider></PluginProvider></MantineProvider>;
}
it("renders another plugin's icon action without Browser-specific shell behavior", () => {
  const run = vi.fn();
  const plugin = { ...other, ui: { ...other.ui, widgetLinkActions: [{
    id: "other.inspect", label: "Inspect destination", Icon: () => <svg aria-hidden="true"/>,
    useAction: ({ url: destination }: { url: string }) => destination === url ? { run } : null,
  }] } };
  render(<MantineProvider><PluginProvider plugins={[plugin]} host={sessionHost}><WidgetDisclosureProvider>
    <WidgetPanel widgets={[{ key: "Links", lines: [link(url), link("https://other.test/", "Other")], placement: "aboveEditor" }]}/>
  </WidgetDisclosureProvider></PluginProvider></MantineProvider>);

  expect(screen.getAllByRole("link")).toHaveLength(2);
  expect(screen.getAllByRole("button", { name: "Inspect destination" })).toHaveLength(1);
  fireEvent.click(screen.getByRole("button", { name: "Inspect destination" }));

  expect(run).toHaveBeenCalledOnce();
  expect(screen.queryByRole("button", { name: "Open in sidebar" })).toBeNull();
});
it("opens Browser from a widget link with an icon-only action and preserves external opening", async () => {
  render(content());
  const external = screen.getByRole("link", { name: "Frontend" });
  expect(external.getAttribute("href")).toBe(url);
  expect(external.getAttribute("target")).toBe("_blank");

  const action = screen.getByRole("button", { name: "Open in sidebar" });
  expect(action.textContent).toBe("");
  expect(action.hasAttribute("title")).toBe(false);
  fireEvent.click(action);

  expect(screen.getByRole("tab", { name: "Browser" }).getAttribute("aria-selected")).toBe("true");
  expect(screen.getByLabelText("Session preview").getAttribute("src")).toBe(url);
  expect(screen.queryByRole("textbox", { name: "Preview URL" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Edit preview URL" }));
  expect((await screen.findByRole("textbox", { name: "Preview URL" }) as HTMLInputElement).value).toBe(url);
});
it("selects Browser from another open tab and keeps destinations session-scoped", () => {
  const view = render(content());
  fireEvent.click(screen.getByRole("button", { name: "Toggle side panel" }));
  expect(screen.getByText("File content")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Open in sidebar" }));
  expect(screen.getByLabelText("Session preview").getAttribute("src")).toBe(url);

  view.rerender(content("two", true, "https://example.test/second"));
  expect(screen.queryByLabelText("Session preview")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Open in sidebar" }));
  expect(screen.getByLabelText("Session preview").getAttribute("src")).toBe("https://example.test/second");

  view.rerender(content());
  expect(screen.getByLabelText("Session preview").getAttribute("src")).toBe(url);
});
it("keeps widget disclosure and uses updated links instead of stale destinations", () => {
  const view = render(content());
  fireEvent.click(screen.getByRole("button", { name: "Any widget" }));
  expect(screen.queryByRole("button", { name: "Open in sidebar" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: /Any widget/ }));

  view.rerender(content("one", true, "https://example.test/updated?q=1#detail"));
  fireEvent.click(screen.getByRole("button", { name: "Open in sidebar" }));

  expect(screen.getByLabelText("Session preview").getAttribute("src")).toBe("https://example.test/updated?q=1#detail");
});
it("retains expanded mode when opening a widget link", () => {
  render(content());
  fireEvent.click(screen.getByRole("button", { name: "Toggle side panel" }));
  fireEvent.click(screen.getByRole("button", { name: "Expand side panel" }));

  fireEvent.click(screen.getByRole("button", { name: "Open in sidebar" }));

  expect(screen.getByRole("complementary").getAttribute("data-expanded")).toBe("true");
  expect(screen.getByLabelText("Session preview").getAttribute("src")).toBe(url);
});
it.each(["javascript:alert(1)", "http://user:secret@example.test/", window.location.origin + "/settings"])("omits Browser actions for rejected destination %s", destination => {
  render(content("one", true, destination));
  expect(screen.queryByRole("button", { name: "Open in sidebar" })).toBeNull();
});
it("leaves widgets unchanged without Browser and offers no actions outside a session", () => {
  const view = render(content("one", false));
  expect(screen.getByRole("link", { name: "Frontend" }).getAttribute("href")).toBe(url);
  expect(screen.queryByRole("button", { name: "Open in sidebar" })).toBeNull();

  view.rerender(content(null));
  expect(screen.queryByRole("button", { name: "Open in sidebar" })).toBeNull();
});
