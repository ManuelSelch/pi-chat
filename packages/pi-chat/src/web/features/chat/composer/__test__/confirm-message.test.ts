import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { PiClient, ServerMessage } from "@manuelselch/pi-sdk";
import { confirmMessage } from "../utils/confirm-message.js";

let notify: (message: ServerMessage) => void;
let stateChanged: () => void;
let phase = "ready";
let admit: (result: { operationId: string }) => void;
let reject: (error: Error) => void;
let client: PiClient;
let stop: ReturnType<typeof vi.fn>;
beforeEach(() => {
  vi.useFakeTimers(); phase = "ready"; stop = vi.fn();
  client = {
    getSession: () => ({ messages: [] }), getState: () => ({ connection: { phase } }),
    onMessage: (handler: typeof notify) => { notify = handler; return stop; },
    subscribe: (handler: typeof stateChanged) => { stateChanged = handler; return stop; },
    prompt: vi.fn(() => new Promise((resolve, fail) => { admit = resolve; reject = fail; })),
  } as unknown as PiClient;
});
afterEach(() => { vi.useRealTimers(); });
const references = [{ provider: "attachments", id: "image" }];
function echo(text = "Fix it") {
  notify({ type: "event", sessionId: "s", event: "message.finalized", data: { message: { id: "u", role: "user", text, images: [{ index: 0, mimeType: "image/png" }] } } } as ServerMessage);
}

it("waits for the matching user-message echo, not just admission", async () => {
  let delivered = false;
  const pending = confirmMessage(client, "s", "Fix it", references).then(() => { delivered = true; });
  admit({ operationId: "op" });
  await Promise.resolve();
  expect(delivered).toBe(false);

  echo();
  await pending;
  expect(delivered).toBe(true);
  expect(stop).toHaveBeenCalledTimes(2);
  expect(vi.getTimerCount()).toBe(0);
});

it("accepts the echo before its receipt and ignores another message", async () => {
  const pending = confirmMessage(client, "s", "Fix it", references);
  echo("Something else");
  echo();
  admit({ operationId: "op" });

  await expect(pending).resolves.toBeUndefined();
});

it("recognizes Pi image-resize hints appended to the submitted text", async () => {
  const pending = confirmMessage(client, "s", "Fix it", references);
  admit({ operationId: "op" });
  echo("Fix it\n\n[Image: original 2000x1000, displayed at 1000x500. Multiply coordinates by 2.00 to map to original image.]");

  await expect(pending).resolves.toBeUndefined();
});

it("reports uncertain delivery on disconnect and never retries", async () => {
  const pending = confirmMessage(client, "s", "Fix it", references);
  const assertion = expect(pending).rejects.toThrow("unconfirmed");
  phase = "reconnecting"; stateChanged();

  await assertion;
  expect(client.prompt).toHaveBeenCalledTimes(1);
  expect(vi.getTimerCount()).toBe(0);
});

it("keeps attachments on rejected admission or an operation failure", async () => {
  const pending = confirmMessage(client, "s", "Fix it", references);
  const assertion = expect(pending).rejects.toThrow("retained");
  reject(new Error("Not connected"));

  await assertion;
});

it("cleans its timer when a disposed client rejects listener registration", async () => {
  client.onMessage = () => { throw new Error("Client disposed"); };

  await expect(confirmMessage(client, "s", "Fix it", references)).rejects.toThrow("disposed");
  expect(vi.getTimerCount()).toBe(0);
  expect(client.prompt).not.toHaveBeenCalled();
});

it("times out without replaying an unconfirmed message", async () => {
  const pending = confirmMessage(client, "s", "Fix it", references);
  const assertion = expect(pending).rejects.toThrow("No automatic retry");
  admit({ operationId: "op" });
  await vi.advanceTimersByTimeAsync(30000);

  await assertion;
  expect(client.prompt).toHaveBeenCalledTimes(1);
});
