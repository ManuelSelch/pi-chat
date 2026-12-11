export type TerminalOwnerEnd = "session-close" | "session-replace" | "plugin-disable" | "plugin-restart" | "server-shutdown";
type Session = "first" | "second";

/**
 * Draft mechanics, not a second RPC harness. After approval, reuse PiClient,
 * createPiServer, FakeRuntimeAdapter and v2Socket, as existing file-opening and
 * RPC drivers do. Use real node-pty shells and isolated files/HTTP child services;
 * inject only the one requested spawn failure. No model or shell-output double.
 */
export class TerminalPluginDriver {
  private missing(operation: string): never {
    throw new Error(`Scaffolded terminal plugin driver: ${operation}; scenario approval required before implementing mechanics.`);
  }

  start(_options: { enabled?: boolean } = {}): Promise<void> { return this.missing("start real server with exposed terminal plugin and SDK client"); }
  createTwoSessionsInDifferentProjects(): Promise<void> { return this.missing("create two isolated public runtime sessions"); }
  openTerminal(_session: Session): Promise<void> { return this.missing("open named session terminal through plugin RPC"); }
  shouldUseNamedProject(_session: Session): Promise<void> { return this.missing("assert real shell cwd matches named runtime project"); }
  shouldKeepIndependentShells(): Promise<void> { return this.missing("assert distinct PIDs and isolated environment/cwd/output"); }
  shouldReuseShellOnRepeatedOpen(_session: Session): Promise<void> { return this.missing("repeat open including concurrent requests and assert one shell"); }
  shouldRejectUnknownAndRawSessionIds(): Promise<void> { return this.missing("assert unknown and adapter IDs cannot spawn or control a terminal"); }
  shouldRejectCallerSuppliedCwdAndExecutable(): Promise<void> { return this.missing("assert raw wire inputs cannot override host-resolved cwd or shell executable"); }
  startService(_session: Session): Promise<void> { return this.missing("launch real HTTP child and record shell/service PIDs"); }
  sendInputAndLoseResponse(): Promise<void> { return this.missing("drop response after one file-writing command executes; track wire input calls"); }
  reconnect(): Promise<void> { return this.missing("reconnect SDK client to the same live server"); }
  shouldKeepOriginalShellAndService(): Promise<void> { return this.missing("assert same shell PID, generation and serving child PID"); }
  shouldNotReplayInput(): Promise<void> { return this.missing("assert one input request and one file append after reconnection"); }
  restartTerminal(_session: Session): Promise<void> { return this.missing("restart through RPC and capture new generation"); }
  shouldRejectPreviousGenerationInputAndResize(): Promise<void> { return this.missing("reject delayed old-generation writes, stops, restarts and resize without touching new shell"); }
  shouldKeepOtherSessionUsable(): Promise<void> { return this.missing("execute a probe in the unchanged second shell"); }
  beginWaitingForOutput(): Promise<void> { return this.missing("start a bounded long-poll and record pending response"); }
  shouldCompleteOtherRequestsWhileReadWaits(): Promise<void> { return this.missing("assert session snapshot and terminal input complete before long-poll timeout"); }
  produceOutputBeyondRetentionLimit(): Promise<void> { return this.missing("emit known UTF-8/ANSI fixture chunks exceeding the documented byte cap"); }
  shouldBoundOutputAndReportHistoryGap(): Promise<void> { return this.missing("assert byte-bounded response/retention, advancing cursors and explicit stale-cursor gap"); }
  shouldPreserveUnicodeAndAnsiAcrossChunks(): Promise<void> { return this.missing("assert reconstructed multibyte Unicode and ANSI are intact across read boundaries"); }
  shouldGiveTwoReadersIndependentCursors(): Promise<void> { return this.missing("assert one read does not consume output for another client"); }
  startServiceWithStubbornChild(_session: Session): Promise<void> { return this.missing("launch a child tree containing a process that ignores graceful termination"); }
  endOwner(_action: TerminalOwnerEnd): Promise<void> { return this.missing("close/replace runtime, disable/restart plugin or close server through existing APIs"); }
  shouldReleaseAffectedShellsAndChildren(_action: TerminalOwnerEnd): Promise<void> { return this.missing("assert every affected shell/descendant PID exited and fixture ports released"); }
  shouldSettlePendingReads(): Promise<void> { return this.missing("assert pending reads settle or disconnect within their bound, with no dangling waiter"); }
  shouldRespectUnaffectedSessions(_action: TerminalOwnerEnd): Promise<void> { return this.missing("session close/replace preserves second shell; plugin/server teardown releases both"); }
  shouldRejectDisabledTerminalCalls(): Promise<void> { return this.missing("assert disabled plugin exposes no terminal RPC and spawns nothing"); }
  enablePlugin(): Promise<void> { return this.missing("enable terminal through server plugin management"); }
  failNextShellStart(): Promise<void> { return this.missing("inject one PTY spawn failure without replacing normal process mechanics"); }
  shouldReportStartFailureWithoutLeakingProcesses(): Promise<void> { return this.missing("assert safe actionable start failure and zero surviving failed-start resources"); }

  async dispose(): Promise<void> {
    // Scaffold owns no resources yet. Implement exception-safe client/server/child
    // and temporary-directory cleanup together with start(), before running it.
  }
}
