import { expect, test, vi } from "vitest";
import { createReviewHandlers } from "../review-host.js";
import type { Batch } from "../../contract.js";

const frozen: Batch = { version: 1, worktree: "sample", model: "example/model", provider: "openrouter", eligible: 1,
  cases: [{ id: "1", evidence: [{ quote: "Not there", kind: "User feedback", source: "file:///sample.jsonl#L3" }],
    jevPacket: [{ role: "user", text: "Not there" }] }] };
function fixture() {
  const bridge = { prepare: vi.fn(async () => frozen), submit: vi.fn(async () => []) };
  return { bridge, handlers: createReviewHandlers({ getSession: async () => ({ projectPath: "/sample" }) }, bridge) };
}

test("preparing and cancelling a batch never submits it", async () => {
  const { handlers, bridge } = fixture();
  const response = await handlers.prepare({ sessionId: "a" });
  if (!response.ok || !response.value.jobId) throw new Error("Missing prepared batch");
  const input = { sessionId: "a", jobId: response.value.jobId };
  expect(bridge.prepare).toHaveBeenCalledWith("/sample", expect.any(AbortSignal));
  expect(bridge.submit).not.toHaveBeenCalled();
  expect((await handlers.approve({ ...input, sessionId: "b" })).ok).toBe(false);
  expect((await handlers.cancel(input)).ok).toBe(true);
  expect((await handlers.approve(input)).ok).toBe(false);
  expect(bridge.submit).not.toHaveBeenCalled();
});

test("approval submits the server-held snapshot once", async () => {
  const { handlers, bridge } = fixture();
  const response = await handlers.prepare({ sessionId: "a" });
  if (!response.ok || !response.value.jobId) throw new Error("Missing prepared batch");
  const input = { sessionId: "a", jobId: response.value.jobId };
  expect(await handlers.approve(input)).toEqual({ ok: true, value: { status: "running" } });
  expect((await handlers.approve(input)).ok).toBe(false);
  expect(bridge.submit).toHaveBeenCalledExactlyOnceWith(frozen, expect.any(AbortSignal));
  expect(await handlers.status(input)).toEqual({ ok: true, value: { status: "ready", cards: [] } });
});
