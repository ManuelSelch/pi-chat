import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { AgentSessionRuntime, SessionManager, type ExtensionFactory } from "@earendil-works/pi-coding-agent";
import { createAssistantMessageEventStream, type AssistantMessage, type Context } from "@earendil-works/pi-ai";
import { calls, createTestSession, says, when, type TestSession } from "@marcfargas/pi-test-harness";
import type { RuntimeAdapter, RuntimeAdapterFactory } from "@manuelselch/pi-server";
import * as serverPackage from "@manuelselch/pi-server";
import type { SessionTheme } from "@manuelselch/pi-sdk";
import { themeFixture } from "./fixtures/theme-fixture.js";
import { SessionTitleFixture } from "./fixtures/session-title-fixture.js";

export interface AssistantResponse {
  prompt: string;
  reply: string;
  /** Exact hidden context expected immediately before the visible prompt in model input. */
  hiddenContext?: string;
  error?: string;
  /** Keep the model result pending until the test explicitly releases it. */
  hold?: boolean;
  /** Run a real read tool against one of this session's skill fixtures. */
  readSkill?: string;
  tool?: { name: string; args: Record<string, unknown> };
}

export interface TestSessionResources {
  theme?: SessionTheme;
  skills?: readonly { name: string; instructions: string }[];
  enableSkillCommands?: boolean;
  /** Deterministic two-model catalogue with only alpha scoped; no discovery/network credentials. */
  modelPicker?: boolean;
  /** Scripted provider accepts image content; no external model/network is used. */
  imageInput?: boolean;
  /** Optional readable fixture folder name, still isolated inside a temporary directory. */
  projectName?: string;
}

function installSessionManager(harness: TestSession, manager: SessionManager) {
  const { session } = harness;
  (session as unknown as { sessionManager: SessionManager }).sessionManager = manager;
  // The harness binds the runner before the world swaps in its saved session.
  (session.extensionRunner as unknown as { sessionManager: SessionManager }).sessionManager = manager;
  session.agent.state.messages = manager.buildSessionContext().messages;
}

interface OwnedSession {
  harness: TestSession;
  responses: readonly AssistantResponse[];
  adapter: RuntimeAdapter;
}

/** Model responses and opt-in catalogue fixtures are scripted; adapters host real Pi sessions. */
export class TestWorld {
  private readonly ownedRoot: string;
  readonly projectPath: string;
  private readonly sessions = new Map<string, OwnedSession>();
  readonly sessionDir: string;
  private readonly controlledResponses = new Map<string, () => void>();
  private readonly creating = new Set<Promise<RuntimeAdapter>>();
  private reservation?: { responses: readonly AssistantResponse[]; resources: TestSessionResources; started: boolean };
  private disposed = false;
  private disposal?: Promise<void>;
  private readonly extensions: readonly ExtensionFactory[];
  private managedTools?: ExtensionFactory;
  readonly sessionTitle = new SessionTitleFixture();
  private scanGate?: Promise<void>;
  private releaseScan?: () => void;
  catalogueScanBlocked = false;
  private readonly allowHomeSession: boolean;

  constructor(extensions: readonly ExtensionFactory[] = [], allowHomeSession = false, projectName?: string) {
    assert(!projectName || /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(projectName), "Fixture project name must be a safe directory name");
    this.ownedRoot = realpathSync(mkdtempSync(join(tmpdir(), "pi-chat-driver-")));
    this.projectPath = projectName ? join(this.ownedRoot, projectName) : this.ownedRoot;
    mkdirSync(this.projectPath, { recursive: true });
    this.sessionDir = join(this.projectPath, ".pi-sessions");
    this.extensions = [...extensions, this.sessionTitle.extension];
    this.allowHomeSession = allowHomeSession;
  }

  withManagedSessionTools(extension: ExtensionFactory | undefined): RuntimeAdapterFactory {
    this.managedTools = extension;
    return this.factory;
  }

  readonly factory: RuntimeAdapterFactory = {
    newSession: async path => {
      assert(!this.disposed, "Test world is disposed");
      const canonicalPath = realpathSync(path);
      assert(canonicalPath === this.projectPath || canonicalPath.startsWith(`${this.projectPath}/`) || canonicalPath.startsWith(`${this.ownedRoot}/`) || (this.allowHomeSession && canonicalPath === realpathSync(homedir())), "Only the isolated test project may be opened");
      const reservation = this.reservation;
      assert(reservation, "No response script reserved for session creation");
      assert(!reservation.started, "Session creation is already in progress");
      reservation.started = true;
      // Keep the reservation held until the browser has seen success/failure.
      // A requested worktree path creates the session in that checkout.
      return this.create(reservation.responses, undefined, reservation.resources, canonicalPath);
    },
    continueProject: async () => { throw new Error("Continuing a persisted project is not supported by this driver yet"); },
    openSession: async path => {
      assert(!this.disposed, "Test world is disposed");
      assert(path.startsWith(`${this.sessionDir}/`), "Only isolated test sessions may be opened");
      const reservation = this.reservation;
      assert(reservation, "No response script reserved for session opening");
      assert(!reservation.started, "Session opening is already in progress");
      reservation.started = true;
      const cwd = SessionManager.open(path, this.sessionDir).getCwd();
      assert(cwd === this.projectPath || cwd.startsWith(`${this.ownedRoot}/`), "Only isolated saved session working directories may be opened");
      return this.create(reservation.responses, path, reservation.resources, cwd);
    },
  };

  /** Plugin fixture storage is outside every checkout, but removed with this world. */
  ownedStorageFile(name: string): string {
    assert(/^[a-z0-9-]+\.json$/.test(name), "Fixture storage name must be a safe JSON filename");
    const directory = join(this.ownedRoot, "host-storage");
    mkdirSync(directory, { recursive: true });
    return join(directory, name);
  }

  createIndependentRepository(name: string): string {
    assert(/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name), "Fixture repository name must be a safe directory name");
    assert(name !== "host-storage", "Fixture repository name is reserved");
    const directory = join(this.ownedRoot, name);
    // mkdir without recursive deliberately rejects reuse of an existing checkout.
    mkdirSync(directory);
    execFileSync("git", ["init", "--initial-branch", "main", directory], { stdio: "ignore" });
    execFileSync("git", ["-C", directory, "-c", "user.name=Test", "-c", "user.email=test@example.invalid", "commit", "--allow-empty", "-m", "Fixture"], { stdio: "ignore" });
    return directory;
  }

  savedSessionPath(id: string): string {
    const path = this.session(id).adapter.snapshot().sessionPath;
    assert(path, "Conversation must be persisted before reopening");
    return path;
  }

  pauseCatalogueScans(): void {
    assert(!this.scanGate, "Catalogue scans already paused");
    this.scanGate = new Promise(resolve => { this.releaseScan = resolve; });
  }

  resumeCatalogueScans(): void {
    this.releaseScan?.();
    this.releaseScan = undefined;
    this.scanGate = undefined;
    this.catalogueScanBlocked = false;
  }

  async listSessions() {
    if (this.scanGate) {
      this.catalogueScanBlocked = true;
      await this.scanGate;
    }
    return SessionManager.listAll(this.sessionDir);
  }

  reserveSession(responses: readonly AssistantResponse[], resources: TestSessionResources = {}): () => void {
    assert(!this.disposed, "Test world is disposed");
    assert(!this.reservation, "Await Tabs.Create before creating another tab");
    const reservation = { responses: responses.map(response => ({ ...response })), resources, started: false };
    this.reservation = reservation;
    return () => { if (this.reservation === reservation) this.reservation = undefined; };
  }

  create(responses: readonly AssistantResponse[], sessionPath?: string, resources: TestSessionResources = {}, projectPath?: string): Promise<RuntimeAdapter> {
    assert(!this.disposed, "Test world is disposed");
    const task = this.build(responses.map(response => ({ ...response })), sessionPath, resources, projectPath);
    this.creating.add(task);
    // Use both callbacks to avoid an unhandled rejected cleanup promise.
    void task.then(() => this.creating.delete(task), () => this.creating.delete(task));
    return task;
  }

  private async build(responses: readonly AssistantResponse[], sessionPath: string | undefined, resources: TestSessionResources, requestedPath?: string): Promise<RuntimeAdapter> {
    assert(!resources.projectName || /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(resources.projectName), "Fixture project name must be a safe directory name");
    // Home (Quick Chat) paths stay a catalogue concern; the runtime still runs
    // in the isolated project. Only checkouts inside the owned root are adopted.
    const adoptedRoot = requestedPath && (requestedPath === this.projectPath || requestedPath.startsWith(`${this.ownedRoot}/`)) ? requestedPath : undefined;
    const sessionRoot = resources.skills || resources.projectName || resources.theme || resources.modelPicker
      ? mkdtempSync(join(this.projectPath, "skills-session-"))
      : adoptedRoot ?? this.projectPath;
    const cwd = resources.projectName ? join(sessionRoot, resources.projectName) : sessionRoot;
    mkdirSync(cwd, { recursive: true });
    for (const skill of resources.skills ?? []) {
      assert(/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(skill.name), "Fixture skill name must be a safe directory name");
      const dir = join(cwd, "skills", skill.name);
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, "SKILL.md"), `---\nname: ${skill.name}\ndescription: ${skill.name} browser fixture\ndisable-model-invocation: true\n---\n\n${skill.instructions}\n`);
    }
    const extensionFactories = this.managedTools ? [...this.extensions, this.managedTools] : [...this.extensions];
    const harness = await createTestSession({ cwd, extensionFactories });
    let runtime: AgentSessionRuntime | undefined;
    const replacementHarnesses: TestSession[] = [];
    try {
      assert(!this.disposed, "Test world was disposed during session creation");
      const session = harness.session;
      if (resources.imageInput !== undefined) {
        assert(session.model, "Image fixture needs a model");
        session.agent.state.model = { ...session.model, input: resources.imageInput ? ["text", "image"] : ["text"] };
      }
      if (resources.modelPicker) {
        assert(session.model, "Model picker fixture needs the harness model");
        const catalogue = ["scope-test-alpha", "scope-test-beta"].map(id => ({ ...session.model!, id, name: id }));
        session.modelRuntime.getAvailable = async () => catalogue;
        session.modelRuntime.getAvailableSnapshot = () => catalogue;
        session.settingsManager.setEnabledModels([`${catalogue[0]!.provider}/${catalogue[0]!.id}`]);
      }
      if (resources.theme) {
        const theme = await themeFixture(join(cwd, ".pi", "themes"), resources.theme);
        const original = session.resourceLoader.getThemes.bind(session.resourceLoader);
        session.resourceLoader.getThemes = () => ({ ...original(), themes: [theme] });
        session.settingsManager.setTheme(resources.theme.name);
      }
      if (resources.enableSkillCommands !== undefined) session.settingsManager.setEnableSkillCommands(resources.enableSkillCommands);
      harness.prepare(...responses.map(({ prompt, reply, readSkill, tool }) => {
        const skill = readSkill ? session.resourceLoader.getSkills().skills.find((candidate: { name: string }) => candidate.name === readSkill) : undefined;
        assert(!readSkill || skill, `No fixture skill named ${readSkill}`);
        return when(prompt, [...(skill ? [calls("read", { path: skill.filePath })] : []), ...(tool ? [calls(tool.name, tool.args)] : []), says(reply)]);
      }));
      const sessionManager = sessionPath
        ? SessionManager.open(sessionPath, this.sessionDir, cwd)
        : SessionManager.create(cwd, this.sessionDir);
      installSessionManager(harness, sessionManager);
      runtime = new AgentSessionRuntime(session, {
        cwd: harness.cwd, agentDir: harness.cwd,
        modelRuntime: session.modelRuntime,
        settingsManager: session.settingsManager,
        resourceLoader: session.resourceLoader,
        diagnostics: [],
      }, async ({ cwd: targetCwd, sessionManager: manager }) => {
        assert(targetCwd.startsWith(`${this.projectPath}/`) || targetCwd.startsWith(`${this.ownedRoot}/`), "Only isolated child checkouts may replace a test runtime");
        const next = await createTestSession({ cwd: targetCwd, extensionFactories });
        replacementHarnesses.push(next);
        next.prepare(...responses.map(({ prompt, reply }) => when(prompt, [says(reply)])));
        installSessionManager(next, manager);
        return {
          session: next.session,
          extensionsResult: next.session.resourceLoader.getExtensions(),
          services: {
            cwd: targetCwd, agentDir: targetCwd,
            modelRuntime: next.session.modelRuntime,
            settingsManager: next.session.settingsManager,
            resourceLoader: next.session.resourceLoader,
            diagnostics: [],
          },
          diagnostics: [],
        };
      });
      const agent = session.agent as {
        streamFunction: (...args: unknown[]) => { result: () => Promise<AssistantMessage> };
      };
      const playbookStream = agent.streamFunction;
      const firstActions = responses.flatMap(response => [response, ...(response.readSkill ? [undefined] : []), ...(response.tool ? [undefined] : [])]);
      agent.streamFunction = (...args) => {
        const stream = playbookStream(...args);
        const response = firstActions[harness.playbook.consumed - 1];
        if (response?.hiddenContext) {
          const context = args[1] as Context;
          const preceding = context.messages.filter(message => message.role === "user").at(-2);
          assert.ok(preceding, "The model should receive hidden context before the visible user prompt");
          assert.deepEqual(preceding.content, [{ type: "text", text: response.hiddenContext }]);
        }
        if (!response?.hold && !response?.error) return stream;
        if (response.error) {
          const failed = createAssistantMessageEventStream();
          void stream.result().then(message => failed.push({ type: "error", reason: "error", error: { ...message, content: [], stopReason: "error", errorMessage: response.error } }));
          return failed;
        }

        const controlled = createAssistantMessageEventStream();
        let result: AssistantMessage | undefined;
        let released = false;
        let aborted = false;
        const finish = () => {
          if ((!released && !aborted) || !result) return;
          controlled.push(aborted
            ? {
              type: "error",
              reason: "aborted",
              error: { ...result, content: [], stopReason: "aborted" },
            }
            : { type: "done", reason: "stop", message: result });
          this.controlledResponses.delete(session.sessionId);
        };
        void stream.result().then(message => {
          result = message;
          finish();
        });
        const signal = (args[2] as { signal?: AbortSignal } | undefined)?.signal;
        signal?.addEventListener("abort", () => {
          aborted = true;
          finish();
        }, { once: true });
        this.controlledResponses.set(session.sessionId, () => {
          released = true;
          finish();
        });
        return controlled;
      };

      const adapter = serverPackage.createPiRuntimeAdapter(runtime);
      const originalDispose = adapter.dispose.bind(adapter);
      let disposal: Promise<void> | undefined;
      // The server disposes closed tabs; the world also owns cleanup of partial
      // or unregistered sessions. Give both paths the same idempotent disposal.
      adapter.dispose = () => disposal ??= (async () => {
        try { await originalDispose(); }
        finally {
          this.controlledResponses.delete(session.sessionId);
          harness.dispose();
          for (const replacement of replacementHarnesses) replacement.dispose();
        }
      })();
      this.sessions.set(session.sessionId, { harness, responses, adapter });
      return adapter;
    } catch (error) {
      try { await runtime?.dispose(); }
      finally {
        harness.dispose();
        for (const replacement of replacementHarnesses) replacement.dispose();
      }
      throw error;
    }
  }

  private session(id: string): OwnedSession {
    const session = this.sessions.get(id) ?? [...this.sessions.values()].find(session => session.adapter.snapshot().sessionPath === id);
    assert(session, `No test session for active conversation ${id}`);
    return session;
  }

  remainingResponses(id: string): number { return this.session(id).harness.playbook.remaining; }
  releaseControlledResponse(id: string): boolean {
    const release = this.controlledResponses.get(this.session(id).adapter.snapshot().sessionId);
    release?.();
    return !!release;
  }
  nextPrompt(id: string): string | undefined {
    const { responses, harness } = this.session(id);
    return responses[harness.playbook.consumed]?.prompt.trim();
  }

  dispose(): Promise<void> {
    this.disposal ??= (async () => {
      this.disposed = true;
      // A timed-out create can still be loading. Finish its cleanup before
      // removing the project directory, then release every remaining adapter.
      await Promise.allSettled([...this.creating]);
      const results = await Promise.allSettled([...this.sessions.values()].map(session => session.adapter.dispose()));
      rmSync(this.ownedRoot, { recursive: true, force: true });
      const failures = results.flatMap(result => result.status === "rejected" ? [result.reason] : []);
      if (failures.length) throw new AggregateError(failures, "Test world cleanup failed");
    })();
    return this.disposal;
  }
}
