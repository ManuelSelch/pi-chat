// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { ReactNode } from "react";
import type { PluginUIHost } from "@manuelselch/pi-sdk/plugins";
import { BrowserProvider, useBrowser } from "../BrowserProvider.js";

let host: PluginUIHost;
const origin = "http://localhost:8788";
beforeEach(() => {
  host = {
    activeSessionId: "one", sessions: [{ sessionId: "one", status: "idle" }, { sessionId: "two", status: "idle" }],
    connected: true, request: vi.fn(), createSession: vi.fn(), focusSession: vi.fn(), focusComposer: vi.fn(), openQuickSwitcher: vi.fn(),
    useOverlayFocus: () => ({ returnFocus: false, onExitTransitionEnd() {} }),
  };
});
afterEach(cleanup);

function setup() {
  return renderHook(useBrowser, {
    wrapper: ({ children }: { children: ReactNode }) => <BrowserProvider host={host}>{children}</BrowserProvider>,
  });
}

test("keeps the submitted destination separate from the address draft", () => {
  const view = setup();
  act(() => view.result.current.editAddress("http://localhost:5173"));
  expect(view.result.current.preview.url).toBeNull();

  act(() => { expect(view.result.current.navigate(origin)).toBe(true); });
  expect(view.result.current.preview.url).toBe("http://localhost:5173/");
  expect(view.result.current.preview.address).toBe("http://localhost:5173/");

  act(() => view.result.current.editAddress("http://localhost:6000"));
  expect(view.result.current.preview.url).toBe("http://localhost:5173/");
});

test("isolates destinations, address drafts and errors across sessions and Home", () => {
  const view = setup();
  act(() => view.result.current.editAddress("http://localhost:5173"));
  act(() => view.result.current.navigate(origin));
  act(() => view.result.current.editAddress("unfinished"));

  host = { ...host, activeSessionId: "two" };
  view.rerender();
  expect(view.result.current.preview).toMatchObject({ address: "", url: null, error: null });
  act(() => view.result.current.editAddress("javascript:alert(1)"));
  act(() => view.result.current.navigate(origin));
  expect(view.result.current.preview.error).toContain("http://");

  host = { ...host, activeSessionId: null };
  view.rerender();
  act(() => view.result.current.editAddress("http://ignored.test"));
  act(() => view.result.current.navigate(origin));
  expect(view.result.current.preview.url).toBeNull();

  host = { ...host, activeSessionId: "one" };
  view.rerender();
  expect(view.result.current.preview).toMatchObject({ url: "http://localhost:5173/", address: "unfinished", error: null });
});

test("keeps the previous destination on validation failure and clears errors on editing", () => {
  const view = setup();
  act(() => view.result.current.editAddress("http://localhost:5173"));
  act(() => view.result.current.navigate(origin));
  act(() => view.result.current.editAddress("data:text/html,hi"));
  act(() => { expect(view.result.current.navigate(origin)).toBe(false); });
  expect(view.result.current.preview).toMatchObject({ url: "http://localhost:5173/", revision: 1 });
  expect(view.result.current.preview.error).toBeTruthy();

  act(() => view.result.current.editAddress("http://localhost:6000"));
  expect(view.result.current.preview.error).toBeNull();
});

test("reload and resubmitting the same address remount only the current preview", () => {
  const view = setup();
  act(() => view.result.current.reload());
  expect(view.result.current.preview.revision).toBe(0);
  act(() => view.result.current.editAddress("http://localhost:5173"));
  act(() => view.result.current.navigate(origin));
  act(() => view.result.current.reload());
  expect(view.result.current.preview).toMatchObject({ url: "http://localhost:5173/", revision: 2 });
  act(() => view.result.current.navigate(origin));
  expect(view.result.current.preview.revision).toBe(3);
  act(() => view.result.current.clear());
  expect(view.result.current.preview).toEqual({ address: "", url: null, revision: 0, error: null });
});

test("opens an explicit session destination without a separate address edit", () => {
  const view = setup();
  const open = view.result.current.openUrl;
  host = { ...host, activeSessionId: "two" };
  view.rerender();

  act(() => open("one", "http://localhost:5173/new", origin));

  expect(view.result.current.preview.url).toBeNull();
  host = { ...host, activeSessionId: "one" };
  view.rerender();
  expect(view.result.current.preview).toEqual({ address: "http://localhost:5173/new", url: "http://localhost:5173/new", revision: 1, error: null });

  expect(() => view.result.current.openUrl("one", "javascript:alert(1)", origin)).toThrow();
  expect(view.result.current.preview.url).toBe("http://localhost:5173/new");
});

test("requires its provider", () => {
  expect(() => renderHook(useBrowser)).toThrow("Missing browser provider");
});
