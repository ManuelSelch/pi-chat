// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { ReactNode } from "react";
import type { PiClient } from "@manuelselch/pi-sdk";
import type { PluginUIHost } from "@manuelselch/pi-sdk/plugins";
import { previewContract } from "../../../contract.js";
import { BrowserProvider, useBrowser } from "../BrowserProvider.js";
import { usePreviewTabs } from "../use-preview-tabs.js";
import { useWidgetLinkAction } from "../use-widget-link-action.js";

type Preview = { id: string; name: string; url: string };
type PreviewSnapshot = { previews: Preview[]; reveal: { id: string; token: string } | null };
const origin = "http://localhost:8788";
const site = { id: "site", name: "Site", url: "http://localhost:5173/" };
const docs = { id: "docs", name: "Docs", url: "http://localhost:6000/" };
const list = vi.fn<(input: { sessionId: string }) => Promise<PreviewSnapshot>>();
const stop = vi.fn<(input: { sessionId: string; id: string }) => Promise<boolean>>();
let host: PluginUIHost;

beforeEach(() => {
  vi.useFakeTimers();
  list.mockReset().mockResolvedValue({ previews: [], reveal: null });
  stop.mockReset().mockResolvedValue(true);
  host = {
    activeSessionId: "one", sessions: [{ sessionId: "one", status: "idle" }, { sessionId: "two", status: "idle" }],
    connected: true,
    request: invoke => invoke({ plugin: (contract: unknown) => {
      expect(contract).toBe(previewContract);
      return { list, stop };
    } } as unknown as PiClient),
    createSession: vi.fn(), focusSession: vi.fn(), focusComposer: vi.fn(), openQuickSwitcher: vi.fn(),
    useOverlayFocus: () => ({ returnFocus: false, onExitTransitionEnd() {} }),
  };
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

function setup() {
  const openPanel = vi.fn(() => false);
  const view = renderHook(({ url }) => {
    const browser = useBrowser();
    const tabs = usePreviewTabs();
    const link = useWidgetLinkAction({ sessionId: "one", url, applicationOrigin: origin, openPanel });
    return { browser, tabs, link };
  }, {
    initialProps: { url: docs.url },
    wrapper: ({ children }: { children: ReactNode }) => <BrowserProvider host={host}>{children}</BrowserProvider>,
  });
  function updateHost(change: Partial<PluginUIHost>) {
    host = { ...host, ...change };
    view.rerender({ url: docs.url });
  }
  return { view, openPanel, get state() { return view.result.current; },
    switchTo: (sessionId: string | null) => updateHost({ activeSessionId: sessionId }),
    setConnected: (connected: boolean) => updateHost({ connected }),
  };
}
function snapshot(previews: Preview[], id?: string, token = "first"): PreviewSnapshot {
  return { previews, reveal: id ? { id, token } : null };
}
async function tick() { await act(() => vi.advanceTimersByTimeAsync(1000)); }
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve };
}

test("opens all managed previews started between polls and reveals only the latest target", async () => {
  list.mockResolvedValue(snapshot([site, docs], docs.id));
  const app = setup();
  await act(async () => {});

  expect(list).toHaveBeenCalledWith({ sessionId: "one" });
  expect(app.state.tabs.launchers?.map(item => item.label)).toEqual(["Open URL…"]);
  expect(app.state.tabs.tabs.map(tab => tab.label)).toEqual(["Site", "Docs"]);
  expect(app.state.tabs.reveal).toMatchObject({ id: app.state.tabs.activeId });

  const docsId = app.state.tabs.activeId!;
  act(() => app.state.tabs.close(docsId));
  await tick();

  expect(app.state.tabs.tabs.map(tab => tab.label)).toEqual(["Site"]);
  expect(app.state.tabs.reveal).toBeNull();
  expect(stop).not.toHaveBeenCalled();
  expect(app.state.tabs.launchers?.find(item => item.id === docsId)).toBeDefined();

  act(() => { app.state.tabs.launchers?.find(item => item.id === docsId)?.run(); });
  expect(app.state.tabs.tabs.map(tab => tab.label)).toEqual(["Site", "Docs"]);
  expect(app.state.tabs.reveal).toBeNull();

  list.mockResolvedValue(snapshot([site, docs], site.id, "second"));
  await tick();
  expect(app.state.tabs.tabs.map(tab => tab.label)).toEqual(["Site", "Docs"]);
  expect(app.state.tabs.reveal?.token).toBe("managed:second");
});

test("does not embed another host's loopback preview, but keeps manual URLs available", async () => {
  host = { ...host, serverEndpoint: "wss://remote.example/ws" };
  list.mockResolvedValue(snapshot([site], site.id));
  const app = setup();
  await tick();
  expect(list).not.toHaveBeenCalled();
  expect(app.state.tabs.tabs).toEqual([]);
  expect(app.state.tabs.launchers?.map(item => item.label)).toEqual(["Open URL…"]);
});

test("retains tabs on failed snapshots and removes disappeared managed previews on success", async () => {
  list.mockResolvedValueOnce(snapshot([site], site.id)).mockRejectedValueOnce(new Error("Offline"));
  const app = setup();
  await act(async () => {});
  const reveal = app.state.tabs.reveal;

  await tick();
  expect(app.state.tabs.tabs.map(tab => tab.label)).toEqual(["Site"]);
  expect(app.state.tabs.reveal).toBe(reveal);

  await tick();
  expect(app.state.tabs.tabs).toEqual([]);
  expect(app.state.tabs.launchers?.map(item => item.label)).toEqual(["Open URL…"]);
  expect(app.state.tabs.reveal).toBeNull();
});

test("pauses while disconnected, preserves the preview, and reconciles immediately on reconnect", async () => {
  list.mockResolvedValueOnce(snapshot([site], site.id));
  const app = setup();
  await act(async () => {});

  app.setConnected(false);
  await tick();
  expect(list).toHaveBeenCalledOnce();
  expect(app.state.tabs.tabs.map(tab => tab.label)).toEqual(["Site"]);

  app.setConnected(true);
  await act(async () => {});
  expect(list).toHaveBeenCalledTimes(2);
  expect(app.state.tabs.tabs).toEqual([]);
});

test("the Open URL launcher opens a dialog without immediately requesting sidebar activation", async () => {
  const app = setup();
  await act(async () => {});

  act(() => { expect(app.state.tabs.launchers?.find(item => item.label === "Open URL…")?.run()).toBe(false); });
  expect(app.state.browser.dialogOpen).toBe(true);
  expect(app.state.tabs.reveal).toBeNull();

  app.switchTo("two");
  app.switchTo("one");
  expect(app.state.browser.dialogOpen).toBe(false);
});

test("rejects unsafe managed destinations and keeps manual URLs scoped by session", async () => {
  list.mockResolvedValue(snapshot([{ ...site, url: "javascript:alert(1)" }], site.id));
  const app = setup();
  await act(async () => {});

  expect(app.state.tabs.tabs).toEqual([]);
  expect(app.state.tabs.launchers?.map(item => item.label)).toEqual(["Open URL…"]);
  expect(app.state.tabs.reveal).toBeNull();
  act(() => { app.state.browser.openUrl("one", docs.url, origin); });
  const manual = app.state.tabs.activeId!;

  const staleOpen = app.state.browser.openUrl;
  app.switchTo("two");
  expect(staleOpen("one", site.url, origin)).toBe(false);
  expect(app.state.tabs.tabs).toEqual([]);
  app.switchTo(null);
  expect(app.state.tabs.launchers).toEqual([]);
  app.switchTo("one");
  expect(app.state.tabs.activeId).toBe(manual);
  expect(app.state.tabs.tabs).toHaveLength(1);
});

test("ignores an old list response after leaving and returning to the same session", async () => {
  const old = deferred<PreviewSnapshot>();
  list.mockReturnValueOnce(old.promise);
  const app = setup();
  app.switchTo("two");
  list.mockResolvedValue(snapshot([docs], docs.id));
  app.switchTo("one");
  await act(async () => {});

  await act(async () => old.resolve(snapshot([site], site.id)));

  expect(app.state.tabs.tabs.map(tab => tab.label)).toEqual(["Docs"]);
  expect(app.state.tabs.launchers?.map(item => item.label)).toEqual(["Open URL…"]);
});

test("stops a managed preview once and discards a list that began before the stop completed", async () => {
  const old = deferred<PreviewSnapshot>();
  list.mockResolvedValueOnce(snapshot([site], site.id)).mockReturnValueOnce(old.promise);
  const app = setup();
  await act(async () => {});
  const active = app.state.tabs.activeId!;
  await tick();

  const result = deferred<boolean>();
  stop.mockReturnValueOnce(result.promise);
  act(() => { void app.state.browser.stop(active); void app.state.browser.stop(active); });
  expect(stop).toHaveBeenCalledExactlyOnceWith({ sessionId: "one", id: site.id });
  await act(async () => result.resolve(true));
  await act(async () => old.resolve(snapshot([site], site.id)));

  expect(app.state.tabs.tabs).toEqual([]);
  expect(app.state.tabs.launchers?.map(item => item.label)).toEqual(["Open URL…"]);
});

test("keeps a failed stop retryable without closing its tab", async () => {
  list.mockResolvedValue(snapshot([site], site.id));
  stop.mockRejectedValueOnce(new Error("Offline"));
  const app = setup();
  await act(async () => {});
  const id = app.state.tabs.activeId!;

  await act(() => app.state.browser.stop(id));
  expect(app.state.browser.state.previews.get(id)?.stopStatus).toBe("error");
  expect(app.state.tabs.activeId).toBe(id);

  await act(() => app.state.browser.stop(id));
  expect(app.state.tabs.tabs).toEqual([]);
});

test("retains the generic widget link action without needing a root panel or duplicating a preview", async () => {
  const app = setup();
  await act(async () => {});

  act(() => app.state.link?.run());
  const first = app.state.tabs.reveal!;
  act(() => app.state.link?.run());

  expect(app.openPanel).not.toHaveBeenCalled();
  expect(app.state.tabs.tabs).toHaveLength(1);
  expect(app.state.tabs.reveal?.id).toBe(first.id);
  expect(app.state.tabs.reveal?.token).not.toBe(first.token);
  app.view.rerender({ url: `${origin}/settings` });
  expect(app.state.link).toBeNull();
});
