import { vi } from "vitest";

/** Records diagnostics POSTs made through global fetch. */
export class FakeDiagnosticsEndpoint {
  private readonly calls: { url: string; init: RequestInit }[] = [];
  static install(): FakeDiagnosticsEndpoint {
    const endpoint = new FakeDiagnosticsEndpoint();
    vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => { endpoint.calls.push({ url, init }); return new Response(null, { status: 204 }); }));
    return endpoint;
  }
  urls(): string[] { return this.calls.map(call => call.url); }
  options(): RequestInit[] { return this.calls.map(({ init: { body: _body, ...options } }) => options); }
  /** Each report's events, in send order. */
  reports(): unknown[][] { return this.calls.map(call => JSON.parse(String(call.init.body)).events); }
  rawBodies(): string { return this.calls.map(call => String(call.init.body)).join("\n"); }
}

/** Replaces PerformanceObserver so tests can emit long-task entries. */
export class FakeMainThread {
  private observer?: (entries: { duration: number }[]) => void;
  static install(): FakeMainThread {
    const thread = new FakeMainThread();
    vi.stubGlobal("PerformanceObserver", class {
      constructor(callback: (list: { getEntries(): { duration: number }[] }) => void) { thread.observer = entries => callback({ getEntries: () => entries }); }
      observe() {}
      disconnect() {}
    });
    return thread;
  }
  stall(durationMs: number): void { this.observer?.([{ duration: durationMs }]); }
}
