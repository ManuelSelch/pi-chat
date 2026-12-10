import { spawn, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, expect, it } from "vitest";

/** Real worker and IPC, with an isolated state directory and no managed server. */
class WorkerDriver {
  private root = mkdtempSync(join(tmpdir(), "pi-chat-worker-"));
  private directory = join(this.root, "state with spaces");
  private child?: ChildProcess;
  private exited?: Promise<number | null>;
  private ready?: Promise<unknown[]>;
  private stderr = "";
  private port = 0;

  async setup() {
    const socket = createServer();
    await new Promise<void>(done => socket.listen(0, "127.0.0.1", done));
    const address = socket.address();
    if (!address || typeof address === "string") throw new Error("No fixture port");
    this.port = address.port;
    await new Promise<void>(done => socket.close(() => done()));
    mkdirSync(join(this.directory, "lifecycle-lock"), { recursive: true });
  }
  launch(ipc: boolean, cli: string[] = [], delayed = false) {
    const preload = delayed ? ["--import", "data:text/javascript,await new Promise(done=>setTimeout(done,150))"] : [];
    this.child = spawn(process.execPath, [...preload, fileURLToPath(new URL("../worker.mjs", import.meta.url)), ...cli], {
      stdio: ipc ? ["ignore", "pipe", "pipe", "ipc"] : ["ignore", "pipe", "pipe"],
    });
    if (ipc) this.ready = once(this.child, "message");
    this.child.stderr!.on("data", chunk => { this.stderr += chunk; });
    this.exited = new Promise((done, reject) => {
      this.child!.once("error", reject);
      this.child!.once("exit", done);
    });
  }
  async handOff(owned = true) {
    expect((await this.ready)![0]).toBe("ready");
    const accepted = once(this.child!, "message");
    if (owned) writeFileSync(join(this.directory, "lifecycle-lock/owner.json"), JSON.stringify({ pid: this.child!.pid }));
    await new Promise<void>((done, reject) => this.child!.send({
      directory: this.directory, id: "ipc-job", action: "stop", npmCli: "unused",
      config: { home: this.root, cwd: this.root, port: this.port, nodePath: process.execPath },
    }, error => error ? reject(error) : done()));
    expect((await accepted)[0]).toBe("accepted");
    this.child!.disconnect();
  }
  async disconnectBeforeHandoff() { await this.ready; this.child!.disconnect(); }
  async shouldSucceed() {
    expect(await this.exited).toBe(0);
    expect(JSON.parse(readFileSync(join(this.directory, "operation.json"), "utf8"))).toMatchObject({ id: "ipc-job", phase: "succeeded" });
    expect(existsSync(join(this.directory, "lifecycle-lock"))).toBe(false);
  }
  async shouldRejectWithoutMutation() {
    expect(await this.exited).toBe(1);
    expect(this.stderr).toBe("");
    expect(existsSync(join(this.directory, "operation.json"))).toBe(false);
    expect(existsSync(join(this.directory, "lifecycle-lock"))).toBe(true);
  }
  async dispose() {
    if (this.child && this.child.exitCode === null && this.child.signalCode === null) this.child.kill();
    await this.exited;
    rmSync(this.root, { recursive: true, force: true });
  }
}

let worker: WorkerDriver;
beforeEach(async () => { worker = new WorkerDriver(); await worker.setup(); });
afterEach(async () => worker.dispose());

it("runs only the IPC job, ignoring CLI job input", async () => {
  worker.launch(true, [JSON.stringify({ directory: "../../not-the-job" })]);

  await worker.handOff();

  await worker.shouldSucceed();
});

it("waits for delayed ESM startup and acknowledges the job before disconnect", async () => {
  worker.launch(true, [], true);

  await worker.handOff();

  await worker.shouldSucceed();
});

it("rejects CLI input without an IPC parent before parsing it", async () => {
  worker.launch(false, ["not JSON"]);

  await worker.shouldRejectWithoutMutation();
});

it("leaves recovery to the next requester if the parent disconnects before handoff", async () => {
  worker.launch(true);

  await worker.disconnectBeforeHandoff();

  await worker.shouldRejectWithoutMutation();
});

it("does not mutate state without the handed-off lock", async () => {
  worker.launch(true);

  await worker.handOff(false);

  await worker.shouldRejectWithoutMutation();
});
