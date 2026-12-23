import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { FilesAnswer } from "../../agent-view-contract.js";
import { FilesAgentView } from "../agent-view.js";

let view: FilesAgentView;
beforeEach(() => { vi.useFakeTimers(); view = new FilesAgentView(); });
afterEach(() => { view.dispose(); vi.useRealTimers(); });

it("opens README at a line in the requesting session without returning any selection", async () => {
  const other = view.listen("other", "other-window");
  const waiting = view.listen("session", "window");
  const result = view.request("session", { kind: "open", path: "README.md", line: 10 });
  const call = await waiting;
  expect(call).toMatchObject({ action: { kind: "open", path: "README.md", line: 10 } });
  expect(view.complete("other-window", call!.id, { kind: "opened" })).toBe(false);
  expect(view.complete("window", call!.id, { kind: "selection", text: "private" })).toBe(false);
  expect(view.complete("window", call!.id, { kind: "opened" })).toBe(true);
  expect(await result).toEqual({ kind: "opened" });
  await vi.runAllTimersAsync();
  expect(await other).toBeNull();
});

it("returns a selection only for a See request and honors denial", async () => {
  const waiting = view.listen("session", "window");
  const denied = view.request("session", { kind: "see" });
  const call = await waiting;
  expect(view.complete("window", call!.id, { kind: "denied", text: "private" } as FilesAnswer)).toBe(true);
  expect(await denied).toEqual({ kind: "denied" });

  const next = view.listen("session", "window");
  const allowed = view.request("session", { kind: "see" });
  const nextCall = await next;
  expect(view.complete("window", nextCall!.id, { kind: "selection", text: "selected" })).toBe(true);
  expect(await allowed).toEqual({ kind: "selection", text: "selected" });
});

it("reports no active view instead of rerouting to a different session", async () => {
  const waiting = view.listen("other", "window");
  const result = view.request("session", { kind: "open", path: "README.md", line: 10 });
  await vi.advanceTimersByTimeAsync(500);
  expect(await result).toEqual({ kind: "noView" });
  view.leave("window");
  expect(await waiting).toBeNull();
});

it("drops in-flight actions when the view changes or the turn is cancelled", async () => {
  const waiting = view.listen("session", "window");
  const signal = new AbortController();
  const result = view.request("session", { kind: "open", path: "README.md", line: 10 }, signal.signal);
  const call = await waiting;
  signal.abort();
  expect(await result).toEqual({ kind: "noView" });
  expect(view.complete("window", call!.id, { kind: "opened" })).toBe(false);
});
