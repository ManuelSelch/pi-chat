import { expect, test, vi } from "vitest";
import { SessionRegistry } from "../../../../src/application/session-registry.js";
import { FakeRuntimeAdapter } from "../../../infra/fake-runtime-adapter.js";

test("notifies runtime identity ending for close, replacement and rekey, not navigation", async () => {
  const ended = vi.fn();
  const registry = new SessionRegistry(() => {}, ended);
  registry.add(new FakeRuntimeAdapter("first"));
  registry.add(new FakeRuntimeAdapter("second"));
  registry.get("first");
  expect(ended).not.toHaveBeenCalled();

  await registry.replace("first", new FakeRuntimeAdapter("first"));
  expect(ended.mock.calls).toEqual([["first"]]);
  registry.rekey("first", "new-first");
  expect(ended.mock.calls).toEqual([["first"], ["first"]]);
  await registry.close("second");
  expect(ended.mock.calls).toEqual([["first"], ["first"], ["second"]]);
  await registry.dispose();
});

test("does not announce a session ended when its disposal failed", async () => {
  const ended = vi.fn();
  const registry = new SessionRegistry(() => {}, ended);
  const adapter = new FakeRuntimeAdapter("first");
  vi.spyOn(adapter, "dispose").mockImplementationOnce(() => { throw new Error("incomplete"); });
  registry.add(adapter);

  await expect(registry.close("first")).rejects.toThrow("incomplete");
  expect(ended).not.toHaveBeenCalled();
  expect(registry.has("first")).toBe(true);
  await registry.close("first");
  expect(ended).toHaveBeenCalledExactlyOnceWith("first");
});
