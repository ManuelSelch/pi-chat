import { expect, it } from "vitest";
import { applySnapshot, initialSessionState, reduceSessionMessage } from "../src/session-state.js";
import { eventSchema, type Event } from "../src/protocol/v2.js";
import { snap, event } from "./v2-fixtures.js";
const reduce = (state = applySnapshot(initialSessionState, snap()), value: unknown) => reduceSessionMessage(state, eventSchema.parse(value) as Extract<Event, { sessionId: string }>);
it("preserves observed same-connection drafts across running snapshots, but not different runs", () => {
  const state = reduce(undefined, event("message.delta", { runId: "r", delta: "partial" }, 1)); expect(state.draft?.text).toBe("partial");
  const snapshot = snap("s", 2); snapshot.runtime = { status: "running", runId: "r" }; expect(applySnapshot(state, snapshot).draft).toBe(state.draft); expect(applySnapshot(state, snapshot).status).toBe("running");
  snapshot.runtime.runId = "different"; expect(applySnapshot(state, snapshot).draft).toBeUndefined();
});
it("drops drafts on disconnect, rejects same-process stale snapshots and restores error state", () => {
  const state = reduce(undefined, event("message.delta", { runId: "r", delta: "partial" }, 3));
  expect(reduceSessionMessage(state, { type: "connectionLost" }).draft).toBeUndefined(); expect(applySnapshot(state, snap("s", 0))).toBe(state);
  const snapshot = snap("s", 4); snapshot.runtime.lastError = "provider failed"; expect(applySnapshot(state, snapshot).error).toBe("provider failed");
});
it("keeps notifications transient and consumes their core watermark", () => {
  const state = reduce(undefined, event("notification.created", { level: "info", message: "Notice" }, 1)); expect(state.sequence).toBe(1); expect(state.messages).toEqual([]);
});
it("merges running tool cards and never rewinds finalized tools", () => {
  const running = reduce(undefined, event("tool.updated", { runId: "r", tool: { toolCallId: "t", name: "read", status: "running", argsText: "file" } }, 1));
  const finished = reduce(running, event("tool.updated", { runId: "r", tool: { toolCallId: "t", name: "read", status: "success", outputText: "done" } }, 2));
  expect(finished.messages[0]).toMatchObject({ tool: { argsText: "file", outputText: "done", status: "success" } });
  expect(reduce(finished, event("tool.updated", { runId: "r", tool: { toolCallId: "t", name: "read", status: "running" } }, 3)).messages).toBe(finished.messages);
});
it("deduplicates finalized history and clears only assistant drafts", () => {
  const draft = reduce(undefined, event("message.delta", { runId: "r", delta: "answer" }, 1));
  const user = reduce(draft, event("message.finalized", { runId: "r", message: { id: "u", role: "user", text: "ask" } }, 2)); expect(user.draft).toBeDefined();
  const final = reduce(user, event("message.finalized", { runId: "r", message: { id: "a", role: "assistant", text: "answer", thinking: "reason" } }, 3)); expect(final.draft).toBeUndefined();
  expect(reduce(final, event("message.finalized", { runId: "r", message: { id: "a", role: "assistant", text: "answer", thinking: "reason" } }, 4)).messages).toBe(final.messages);
  const next = reduce(final, event("message.delta", { runId: "next", delta: "new draft" }, 4));
  expect(reduce(next, event("message.finalized", { runId: "r", message: { id: "a", role: "assistant", text: "updated answer" } }, 5)).draft).toBe(next.draft);
});
it("keeps structured model/thinking settings authoritative independently of footer presentation", () => {
  const current = applySnapshot(initialSessionState, snap());
  const settings = { model: "provider/new", availableModels: ["provider/new", "provider/old"], thinkingLevel: "high" as const, availableThinkingLevels: ["off", "high"] as const };
  const next = reduceSessionMessage(current, eventSchema.parse(event("settings.changed", settings, 1)) as Extract<Event, { sessionId: string }>);
  expect(next.settings).toEqual(settings);
  expect(next.actions.features.find(feature => feature.id === "model.select")?.state).toEqual({ value: settings.model, options: settings.availableModels });
  expect(next.actions.features.find(feature => feature.id === "thinking.level")?.state).toEqual({ value: "high", options: ["off", "high"] });
});
it("revisions optional presentation independently from core sequences", () => {
  const presentation = { revision: 10, widgets: [{ key: "w", placement: "future", lines: ["data"] }], footer: [] };
  const state = reduce(undefined, { ...event("presentation.changed", presentation), sessionId: "s" }); expect(state.sequence).toBe(0); expect(state.widgets).toEqual(presentation.widgets);
  expect(reduce(state, { ...event("presentation.changed", { ...presentation, revision: 9, widgets: [] }), sessionId: "s" })).toBe(state);
});

it("does not let stale or duplicate events overwrite the steering queue", () => {
  const state = reduce(undefined, event("steering.queue.changed", { messages: ["Keep this"] }, 3));

  const duplicate = reduce(state, event("steering.queue.changed", { messages: [] }, 3));
  const stale = reduce(state, event("steering.queue.changed", { messages: [] }, 2));
  const cleared = reduce(state, event("steering.queue.changed", { messages: [] }, 4));

  expect(state.steeringMessages).toEqual(["Keep this"]);
  expect(duplicate.steeringMessages).toEqual(["Keep this"]);
  expect(stale.steeringMessages).toEqual(["Keep this"]);
  expect(cleared).toMatchObject({ sequence: 4, steeringMessages: [] });
});

it("accumulates answer and thinking deltas separately and resets both for a new run", () => {
  const partial = reduce(undefined, event("message.delta", { runId: "r", delta: "Part " }, 1));
  const thought = reduce(partial, event("message.thinking.delta", { runId: "r", delta: "First, " }, 2));
  const answer = reduce(thought, event("message.delta", { runId: "r", delta: "one" }, 3));
  const complete = reduce(answer, event("message.thinking.delta", { runId: "r", delta: "check" }, 4));
  const next = reduce(complete, event("message.delta", { runId: "next", delta: "New answer" }, 5));

  expect(complete.draft).toEqual({ runId: "r", text: "Part one", thinking: "First, check" });
  expect(next.draft).toEqual({ runId: "next", text: "New answer", thinking: "" });
});

it("keeps the last runtime error while idle and clears it when a new run starts", () => {
  const failed = reduce(undefined, event("runtime.status", { status: "idle", lastError: "Provider failed" }, 1));

  const idle = reduce(failed, event("runtime.status", { status: "idle" }, 2));
  const retry = reduce(idle, event("runtime.status", { status: "running", runId: "retry" }, 3));

  expect(failed.error).toBe("Provider failed");
  expect(idle.error).toBe("Provider failed");
  expect(retry.status).toBe("running");
  expect(retry.error).toBeUndefined();
});
