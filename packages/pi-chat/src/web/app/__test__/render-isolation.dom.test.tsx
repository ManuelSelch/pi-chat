// @vitest-environment jsdom
import type { ComponentProps } from "react";
import { act, cleanup, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { App } from "../App.js";
import { AppControllerProvider, useAppController } from "../AppControllerContext.js";
import { FakeBrowserWebSocket as Socket } from "../../../../testing/infra/fake-browser-websocket.js";
import { coreEvent, presentationEvent, snapshotData, snapshotEvent } from "../../../../testing/infra/v2-fixtures.js";

const counts = vi.hoisted(() => ({ settings: 0, header: 0, navigation: 0, transcript: 0, composer: 0, prompts: 0 }));
vi.mock("../../features/settings/components/SettingsContainer.js", async importOriginal => {
  const actual = await importOriginal<typeof import("../../features/settings/components/SettingsContainer.js")>();
  return { SettingsContainer: (props: ComponentProps<typeof actual.SettingsContainer>) => {
    counts.settings++;
    return <actual.SettingsContainer {...props} />;
  } };
});
vi.mock("../../features/sessions/inbox/components/InboxHeader.js", () => ({ InboxHeader: () => { counts.header++; return null; } }));
vi.mock("../../features/sessions/inbox/components/InboxView.js", () => ({ InboxView: ({ onSelect }: { onSelect(id: string): void }) => { counts.navigation++; return <button onClick={() => onSelect("a")}>Select a</button>; } }));
vi.mock("../../features/chat/transcript/components/MessageList.js", () => ({ MessageList: () => { counts.transcript++; return null; } }));
vi.mock("../../features/chat/composer/components/ComposerView.js", () => ({ ComposerView: () => { counts.composer++; return null; } }));
vi.mock("../../features/extensions/prompts/components/PromptModal.js", () => ({ PromptModal: () => { counts.prompts++; return null; } }));

beforeEach(() => {
  for (const key of Object.keys(counts) as (keyof typeof counts)[]) counts[key] = 0;
  localStorage.clear(); vi.useFakeTimers(); Socket.instances = []; vi.stubGlobal("WebSocket", Socket);
  Object.defineProperty(document, "fonts", { configurable: true, value: { addEventListener: vi.fn(), removeEventListener: vi.fn() } });
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

function mountConversation() {
  render(<App />);
  act(() => vi.advanceTimersByTime(0));
  const socket = Socket.current;
  act(() => { socket.acceptConnection(); socket.initialize([snapshotData({ sessionId: "a", runtime: { status: "running" } }), snapshotData({ sessionId: "b", runtime: { status: "running" } })]); });
  fireEvent.click(screen.getByRole("button", { name: "Select a" }));
  return socket;
}

it("isolates foreground and background text deltas across real application containers", () => {
  const socket = mountConversation();
  expect(counts.settings).toBeGreaterThan(0);
  const before = { ...counts };

  for (let sequence = 1; sequence <= 5; sequence++) act(() => socket.deliver(coreEvent("message.delta", { runId: "r", delta: "token" }, "b", sequence)));

  expect(counts).toEqual(before);

  for (let sequence = 1; sequence <= 5; sequence++) act(() => socket.deliver(coreEvent("message.delta", { runId: "r", delta: "token" }, "a", sequence)));

  expect(counts).toEqual({ ...before, transcript: before.transcript + 5 });
});

it("delivers status, prompt, widget, footer, command and steering changes to their consumers", () => {
  const socket = mountConversation();
  let before = { ...counts };

  act(() => socket.deliver(coreEvent("runtime.status", { status: "idle" }, "a", 1)));

  expect(counts.composer).toBeGreaterThan(before.composer);
  expect(counts.transcript).toBeGreaterThan(before.transcript);
  expect(counts.settings).toBe(before.settings);
  before = { ...counts };

  act(() => socket.deliver(coreEvent("prompt.list.changed", { prompts: [{ id: "p", kind: "input", title: "Question" }] }, "a", 2)));

  expect(counts.composer).toBeGreaterThan(before.composer);
  expect(counts.prompts).toBeGreaterThan(before.prompts);
  before = { ...counts };

  act(() => socket.deliver(presentationEvent({ widgets: [{ key: "w", lines: ["Widget"], placement: "aboveEditor" }], footer: [{ key: "f", text: "Footer", align: "left", variant: "plain" }] }, "a", 1)));

  expect(counts.composer).toBeGreaterThan(before.composer);
  before = { ...counts };

  act(() => socket.deliver(snapshotEvent({ sessionId: "a", throughSequence: 3, commands: [{ name: "test", description: "Test" }], steeringMessages: ["Continue"] })));

  expect(counts.composer).toBeGreaterThan(before.composer);
});

it("keeps retained commands stable and targets selection at invocation time", () => {
  const { result } = renderHook(() => useAppController(), { wrapper: AppControllerProvider });
  act(() => vi.advanceTimersByTime(0));
  const socket = Socket.current;
  act(() => { socket.acceptConnection(); socket.initialize([snapshotData({ sessionId: "a" }), snapshotData({ sessionId: "b" })]); });
  const prompt = result.current.prompt;
  const abort = result.current.abort;

  act(() => { result.current.focusTab("b"); prompt("hello"); abort(); });

  expect(socket.requests.slice(-2)).toMatchObject([{ method: "message.send", sessionId: "b" }, { method: "run.abort", sessionId: "b" }]);
  expect(result.current.prompt).toBe(prompt);
  expect(result.current.abort).toBe(abort);
});
