import { expect, vi } from "vitest";
import type { ExtensionAPI, ExtensionCommandContext } from "@earendil-works/pi-coding-agent";
import piChatExtension from "../../../extension/pi-chat.js";

const mocks = vi.hoisted(() => ({ discover: vi.fn(), readConfig: vi.fn(), readOperation: vi.fn(), request: vi.fn(), probe: vi.fn(), spawn: vi.fn(), npm: vi.fn() }));
vi.mock("../../../src/host/lifecycle/service.mjs", () => ({
  discover: mocks.discover, readConfig: mocks.readConfig, readOperation: mocks.readOperation,
  requestOperation: mocks.request, probePort: mocks.probe, stateDirectory: () => "/state",
}));
vi.mock("../../../src/shared/node/npm-command.js", () => ({ resolveNpmCli: mocks.npm }));
vi.mock("node:child_process", () => ({ spawn: mocks.spawn }));
type Command = Parameters<ExtensionAPI["registerCommand"]>[1];
const config = { port: 9898, cwd: "/project", home: "/registered/checkout", nodePath: "/trusted/node" };

/** Tests command parsing/presentation; real helper behavior has process-level coverage. */
export class LifecycleCommandDriver {
  private command!: Command;
  private notify = vi.fn();
  private exec = vi.fn();
  private register = vi.fn((name: string, value: Command) => { if (name === "pi-chat") this.command = value; });

  constructor() {
    vi.useFakeTimers();
    for (const mock of Object.values(mocks)) mock.mockReset();
    mocks.npm.mockReturnValue("/trusted/npm-cli.js");
    mocks.probe.mockResolvedValue("free");
    mocks.request.mockResolvedValue("operation-id");
    mocks.readOperation.mockReturnValue({ id: "operation-id", phase: "succeeded", message: "Pi Chat restarted: http://127.0.0.1:9898" });
    piChatExtension({ registerCommand: this.register, exec: this.exec } as unknown as ExtensionAPI);
  }
  dispose() { vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); }
  run(args: string) { return this.command.handler(args, { cwd: "/project", ui: { notify: this.notify } } as unknown as ExtensionCommandContext); }
  withRunningServer() { mocks.readConfig.mockReturnValue(config); mocks.discover.mockResolvedValue({ ...config, pid: 12345, id: "incarnation" }); }
  withCrashedServer() { mocks.readConfig.mockReturnValue(config); }
  withFreePort() { mocks.probe.mockResolvedValue("free"); }
  withRestartLockHeld() { mocks.request.mockRejectedValue(new Error("lifecycle lock is held")); }
  withFailedOperation() { mocks.readOperation.mockReturnValue({ id: "operation-id", phase: "failed", message: "npm run build failed; see operation.log" }); }
  withPendingOperation() { mocks.readOperation.mockReturnValue({ id: "operation-id", phase: "building", message: "Restarting Pi Chat: npm run build…" }); }
  withUnmanagedServer() { mocks.probe.mockResolvedValue("pi-chat"); }
  async restartUntilDeadline() {
    this.withPendingOperation();
    const result = this.run("restart");
    await vi.advanceTimersByTimeAsync(600_500);
    await result;
  }
  async shouldOfferLifecycleCommands() {
    expect(this.register.mock.calls.map(([name]) => name)).toEqual(["pi-chat"]);
    expect(await this.command.getArgumentCompletions!("")).toEqual(["start", "stop", "restart"].map(value => ({ value, label: value })));
    expect(await this.command.getArgumentCompletions!("st")).toEqual(["start", "stop"].map(value => ({ value, label: value })));
    expect(await this.command.getArgumentCompletions!("start ")).toBeNull();
  }
  shouldNotify(text: string, level: "info" | "warning" | "error") { expect(this.notify).toHaveBeenCalledWith(expect.stringContaining(text), level); }
  shouldFinishWith(text: string, level: "info" | "error") { expect(this.notify).toHaveBeenLastCalledWith(expect.stringContaining(text), level); }
  shouldNotHaveExecutedCommands() { expect(this.exec).not.toHaveBeenCalled(); }
  shouldNotHaveSignaledProcesses() { expect(mocks.request).not.toHaveBeenCalled(); }
  shouldNotHaveRequestedReplacement() { expect(mocks.request).not.toHaveBeenCalled(); }
  shouldNotHaveSpawnedProcesses() { expect(mocks.spawn).not.toHaveBeenCalled(); }
  shouldHaveRequested(action: string) { expect(mocks.request).toHaveBeenCalledWith("/state", action, config, action === "stop" ? "" : "/trusted/npm-cli.js"); }
  shouldHaveStartedOn(port: number, cwd: string) {
    expect(mocks.request).toHaveBeenCalledWith("/state", "start", expect.objectContaining({ port, cwd }), "/trusted/npm-cli.js");
  }
}
