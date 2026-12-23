import { randomUUID } from "node:crypto";
import type { FilesAction, FilesAnswer, FilesCall } from "../agent-view-contract.js";

interface Listener { sessionId: string; offer(call: FilesCall | null): void }
interface Request { sessionId: string; viewId?: string; call: FilesCall; finish(answer: FilesAnswer): void }
const maxViews = 128;
const noView = { kind: "noView" } as const;

/** Bounded rendezvous between one native tool call and one live Files view. */
export class FilesAgentView {
  private readonly listeners = new Map<string, Listener>();
  private readonly requests = new Map<string, Request>();
  private disposed = false;

  listen(sessionId: string, viewId: string): Promise<FilesCall | null> {
    if (this.disposed) return Promise.resolve(null);
    if (this.listeners.size >= maxViews || this.listeners.has(viewId)) throw new Error("Files view listener unavailable.");
    return new Promise(resolve => {
      const offer = (call: FilesCall | null) => {
        clearTimeout(timeout);
        this.listeners.delete(viewId);
        resolve(call);
      };
      const timeout = setTimeout(() => offer(null), 1_500);
      this.listeners.set(viewId, { sessionId, offer });
      this.deliver(sessionId);
    });
  }

  request(sessionId: string, action: FilesAction, signal?: AbortSignal): Promise<FilesAnswer> {
    if (this.disposed || signal?.aborted || this.requests.size >= maxViews) return Promise.resolve(noView);
    return new Promise(resolve => {
      const id = randomUUID();
      const finish = (answer: FilesAnswer) => {
        clearTimeout(waitForView);
        clearTimeout(waitForAnswer);
        signal?.removeEventListener("abort", cancel);
        this.requests.delete(id);
        resolve(answer);
      };
      const cancel = () => finish(noView);
      // A listen request may be between its timeout and the browser's next listen.
      const waitForView = setTimeout(() => { if (!this.requests.get(id)?.viewId) cancel(); }, 350);
      const waitForAnswer = setTimeout(cancel, 5_000);
      signal?.addEventListener("abort", cancel, { once: true });
      this.requests.set(id, { sessionId, call: { id, action }, finish });
      this.deliver(sessionId);
    });
  }

  private deliver(sessionId: string): void {
    const listener = [...this.listeners].find(([, candidate]) => candidate.sessionId === sessionId);
    const request = [...this.requests.values()].find(candidate => candidate.sessionId === sessionId && !candidate.viewId);
    if (!listener || !request) return;
    request.viewId = listener[0];
    listener[1].offer(request.call);
  }

  complete(viewId: string, id: string, answer: FilesAnswer): boolean {
    const request = this.requests.get(id);
    if (!request || request.viewId !== viewId) return false;
    const see = request.call.action.kind === "see";
    if (answer.kind === "selection") {
      if (!see) return false;
      request.finish({ kind: "selection", text: answer.text });
      return true;
    }
    if (answer.kind !== "denied" && answer.kind !== "noView" && (see ? answer.kind !== "noSelection" : answer.kind !== "opened" && answer.kind !== "openFailed")) return false;
    request.finish({ kind: answer.kind });
    return true;
  }

  leave(viewId: string): boolean {
    this.listeners.get(viewId)?.offer(null);
    for (const request of this.requests.values()) if (request.viewId === viewId) request.finish(noView);
    return true;
  }

  endSession(sessionId: string): void {
    for (const listener of this.listeners.values()) if (listener.sessionId === sessionId) listener.offer(null);
    for (const request of this.requests.values()) if (request.sessionId === sessionId) request.finish(noView);
  }

  dispose(): void {
    this.disposed = true;
    for (const listener of this.listeners.values()) listener.offer(null);
    for (const request of this.requests.values()) request.finish(noView);
  }
}
