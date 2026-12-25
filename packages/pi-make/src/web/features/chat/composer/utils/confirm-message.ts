import type { AttachmentReference, PiClient, ReadonlyDeep, ServerMessage } from "@manuelselch/pi-sdk";

function matchesText(actual: string, submitted: string): boolean {
  if (actual === submitted) return true;
  if (!actual.startsWith(submitted + "\n\n")) return false;
  // Pi appends normalization hints to the saved user text after resizing images.
  return actual.slice(submitted.length + 2).split("\n").every(line => /^\[Image(?:: original \d+x\d+, displayed at \d+x\d+\. Multiply coordinates by [\d.]+ to map to original image\.| converted from [\w/+-]+ to [\w/+-]+\.)\]$/.test(line));
}

/** Receipt is admission, not delivery. Never clear attachments before the user-message echo. */
export function confirmMessage(client: PiClient, sessionId: string, text: string, references: readonly AttachmentReference[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const existing = new Set(client.getSession(sessionId)?.messages.map(message => message.id));
    let accepted = false, echoed = false, finished = false;
    let operationId: string | undefined;
    let unsubscribe = () => {}, stopState = () => {};
    const failures = new Map<string, string>();
    const timer = setTimeout(() => finish(new Error("Delivery is unconfirmed. Attachments retained; check the conversation before resending. No automatic retry was sent.")), 30_000);

    function finish(error?: Error) {
      if (finished) return;
      finished = true;
      clearTimeout(timer); unsubscribe(); stopState();
      if (error) reject(error); else resolve();
    }
    function failed(error: unknown) {
      finish(new Error((error instanceof Error ? error.message : String(error)) + " Attachments retained; check before resending."));
    }
    function onMessage(message: ReadonlyDeep<ServerMessage>) {
      if (message.type !== "event" || message.sessionId !== sessionId) return;
      if (message.event === "message.finalized" && message.data.message.role === "user" && matchesText(message.data.message.text, text) && (message.data.message.images?.length ?? 0) === references.length && !existing.has(message.data.message.id)) {
        echoed = true;
        if (accepted) finish();
      }
      if (message.event === "operation.finished" && message.data.outcome === "failed") {
        failures.set(message.data.operationId, message.data.error.message);
        if (message.data.operationId === operationId) finish(new Error(message.data.error.message));
      }
      if (message.event === "session.closed") finish(new Error("Session closed. Attachments retained; check the conversation before resending."));
    }

    try {
      unsubscribe = client.onMessage(onMessage);
      stopState = client.subscribe(() => {
        if (!["ready", "synchronizing"].includes(client.getState().connection.phase)) finish(new Error("Connection lost. Delivery is unconfirmed; attachments retained. Check before resending."));
      });
      void client.prompt(sessionId, text, references).then(result => {
        operationId = result.operationId; accepted = true;
        if (echoed) finish();
        else if (failures.has(operationId)) finish(new Error(failures.get(operationId)!));
      }, failed);
    } catch (error) { failed(error); }
  });
}
