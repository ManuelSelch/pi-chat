// @vitest-environment jsdom
import { useState } from "react";
import { MantineProvider } from "@mantine/core";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { PluginUIHost } from "@manuelselch/pi-sdk/plugins";
import { browserUI } from "../../index.js";

const site = "localhost:5173";
const docs = "localhost:6000";
const host: PluginUIHost = {
  activeSessionId: "one", sessions: [{ sessionId: "one", status: "idle" }], connected: false,
  request: vi.fn(), createSession: vi.fn(), focusSession: vi.fn(), focusComposer: vi.fn(), openQuickSwitcher: vi.fn(),
  useOverlayFocus: () => ({ returnFocus: false, onExitTransitionEnd() {} }),
};

// Stand-in for the SDK shell: it invokes plugin callbacks and renders one mounted contribution.
function PreviewShell() {
  const entry = browserUI.contributions[0]!;
  const tabs = entry.useTabs();
  const [active, setActive] = useState(true);
  return <>
    <button onClick={() => setActive(!active)}>Toggle contribution</button>
    {tabs.launchers?.map(item => <button key={item.id} onClick={() => item.run()}>{item.label === "Open URL…" ? item.label : `Launch ${item.label}`}</button>)}
    {tabs.tabs.map(tab => <span key={tab.id}>
      <button onClick={() => tabs.select(tab.id)}>{tab.label}</button>
      {tabs.close && <button onClick={() => tabs.close?.(tab.id)}>{`Close ${tab.label}`}</button>}
    </span>)}
    <entry.Component active={active} renderToolbar={actions => actions}
      RefreshAction={({ label, onRefresh }) => <button onClick={onRefresh}>{label}</button>}/>
    <browserUI.Overlay/>
  </>;
}

class PreviewDriver {
  launch() { render(<MantineProvider env="test"><browserUI.Provider host={host}><PreviewShell/></browserUI.Provider></MantineProvider>); }
  private click(name: string) { fireEvent.click(screen.getByRole("button", { name })); }
  private enterUrl(value: string) { fireEvent.change(screen.getByRole("textbox", { name: "Preview URL" }), { target: { value } }); }
  openUrl(value: string) { this.click("Open URL…"); this.enterUrl(value); this.click("Open"); }
  private action(name: string) {
    this.click("Preview actions");
    fireEvent.click(screen.getByRole("menuitem", { name }));
  }
  editUrl(value: string) {
    if (!screen.queryByRole("textbox", { name: "Preview URL" })) this.action("Edit URL…");
    this.enterUrl(value);
    fireEvent.submit(screen.getByRole("form", { name: "Preview navigation" }));
  }
  select(name: string) { this.click(name); }
  close(name: string) { this.click(`Close ${name}`); }
  reopen(name: string) { this.click(`Launch ${name}`); }
  remove() { this.action("Remove preview"); }
  reload() { this.action("Reload"); }
  toggleContribution() { this.click("Toggle contribution"); }
  frame(name: string) { return screen.getByTitle(name); }
  shouldShowFrame(name: string, frame: HTMLElement) {
    expect(this.frame(name)).toBe(frame);
    expect(frame.closest("section")?.hidden).toBe(false);
  }
  shouldKeepFrameHidden(name: string, frame: HTMLElement) {
    expect(this.frame(name)).toBe(frame);
    expect(frame.closest("section")?.hidden).toBe(true);
    expect(frame.closest("section")?.hasAttribute("inert")).toBe(true);
  }
  shouldNotMountFrame(name: string) { expect(screen.queryByTitle(name)).toBeNull(); }
  shouldNotOfferPreview(name: string) { expect(screen.queryByRole("button", { name: `Launch ${name}` })).toBeNull(); }
  shouldReject(message: string) { expect(screen.getByText(message)).toBeTruthy(); }
}
let app: PreviewDriver;
beforeEach(() => { app = new PreviewDriver(); app.launch(); });
afterEach(cleanup);

test("switching tabs or hiding the contribution keeps each open iframe mounted", () => {
  app.openUrl(`http://${site}`);
  const first = app.frame(site);
  app.openUrl(`http://${docs}`);
  const second = app.frame(docs);

  app.shouldKeepFrameHidden(site, first);
  app.shouldShowFrame(docs, second);
  app.select(site);
  app.shouldShowFrame(site, first);
  app.shouldKeepFrameHidden(docs, second);

  app.toggleContribution();
  app.shouldKeepFrameHidden(site, first);
  app.toggleContribution();
  app.shouldShowFrame(site, first);
});

test("closing a tab keeps its launcher while removing a manual preview deletes both", () => {
  app.openUrl(`http://${site}`);
  app.close(site);
  app.shouldNotMountFrame(site);

  app.reopen(site);
  app.shouldShowFrame(site, app.frame(site));
  app.remove();

  app.shouldNotMountFrame(site);
  app.shouldNotOfferPreview(site);
});

test("reload and edit replace only the selected manual iframe, and invalid edits leave it intact", () => {
  app.openUrl(`http://${docs}`);
  const other = app.frame(docs);
  app.openUrl(`http://${site}`);
  const original = app.frame(site);

  app.reload();
  const reloaded = app.frame(site);
  expect(reloaded).not.toBe(original);
  app.editUrl("javascript:alert(1)");
  app.shouldReject("Enter a full http:// or https:// preview URL.");
  app.shouldShowFrame(site, reloaded);

  app.editUrl(`http://${site}/changed`);
  expect(app.frame(site).getAttribute("src")).toBe(`http://${site}/changed`);
  app.shouldKeepFrameHidden(docs, other);
});

test("rejects unsafe URLs in the launcher before creating a preview", () => {
  app.openUrl("http://user:pass@localhost:5173/");

  app.shouldReject("Preview URLs must not contain credentials.");
  app.shouldNotMountFrame(site);
  app.shouldNotOfferPreview(site);
});
