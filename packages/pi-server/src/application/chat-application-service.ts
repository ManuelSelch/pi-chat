import { homedir } from "node:os";
import { isAbsolute, relative, resolve, sep } from "node:path";
import { existsSync, realpathSync } from "node:fs";
import { canonicalSessionPath } from "../projects/session-path.js";
import { validateProjectPath } from "../projects/project-path.js";
import type { CancellationSignal } from "@manuelselch/pi-sdk";
import type { ImageContent, UiPromptResult, WebFeature } from "@manuelselch/pi-sdk/protocol";
import type { RuntimeAdapter, RuntimeAdapterFactory, RuntimeEvent, RuntimeSnapshot } from "../runtime/contracts.js";
import { ProjectSessionService } from "../projects/project-session-service.js";
import type { ProjectCatalogue } from "../projects/catalogue-types.js";
import type { RestartService } from "../bootstrap/restart-service.js";
import type { ScopedSession, SessionScope, SessionScopeOptions } from "./session-scope.js";
import type { ArchivedSession } from "../projects/project-metadata-store.js";
import { SessionRegistry } from "./session-registry.js";
import { runFeatureAction, type FeatureCommand } from "./feature-actions.js";

function firstUserMessage(snapshot: RuntimeSnapshot): string | undefined {
  for (const message of snapshot.messages) {
    if (message.role === "user") return message.text;
  }
  return undefined;
}

/** The one command this service implements itself, added to every session's catalogue. */
const RELOAD_COMMAND = {
  name: "reload",
  description: "Reload this session's Pi runtime to pick up changed extensions",
  source: "native" as const,
};

export class SessionBusyError extends Error { readonly code = "sessionBusy"; }

function projectInScope(root: string, path: string, descendants: boolean): boolean {
  if (root === path) return true;
  if (!descendants) return false;
  const child = relative(root, path);
  return !isAbsolute(child) && child !== ".." && !child.startsWith(`..${sep}`);
}

export class ChatApplicationService {
  private readonly listeners = new Set<(sessionId: string, event: RuntimeEvent) => void>();
  private readonly sessions: SessionRegistry;
  private readonly endedListeners = new Set<(sessionId: string) => void>();

  onSessionEnded(listener: (sessionId: string) => void): () => void {
    this.endedListeners.add(listener);
    return () => { this.endedListeners.delete(listener); };
  }
  private readonly sessionMutations = new Set<string>();
  private readonly pendingWork = new Map<string, number>();
  private readonly deferredRelocations = new Map<string, { resolveProjectPath: () => Promise<string>; signal: CancellationSignal }>();
  private readonly openingPaths = new Map<string, Promise<string>>();
  private readonly reservedPaths = new Map<string, boolean>();
  private readonly enteringPaths = new Map<string, number>();
  private readonly scopeGenerations = new Map<string, number>();
  private readonly descendantScopeGenerations = new Map<string, number>();
  private scopeGeneration = 0;

  private canonicalPath(path: string): string {
    try { return realpathSync(path); } catch { return resolve(path); }
  }

  private assertPathMutable(path: string): void {
    const canonical = this.canonicalPath(path);
    for (const [root, descendants] of this.reservedPaths) {
      if (projectInScope(root, canonical, descendants)) throw new SessionBusyError("That project has a session operation in progress.");
    }
  }

  getSessions(projectPaths: readonly string[], { includeDescendants = false }: SessionScopeOptions = {}): ScopedSession[] {
    const paths = [...new Set(projectPaths.map(path => this.canonicalPath(path)))];
    return this.sessions.list().flatMap(({ sessionId }) => {
      const session = this.getSession(sessionId);
      const projectPath = this.canonicalPath(session.projectPath);
      return paths.some(root => projectInScope(root, projectPath, includeDescendants)) ? [{ ...session, sessionId, projectPath }] : [];
    });
  }

  async withSessionScope<T>(
    projectPaths: readonly string[],
    operation: (scope: SessionScope) => Promise<T>,
    options: SessionScopeOptions = {},
    onArchived?: (archives: readonly ArchivedSession[]) => void,
  ): Promise<T> {
    const paths = new Set(projectPaths.map(path => this.canonicalPath(path)));
    const descendants = options.includeDescendants ?? false;
    for (const path of paths) {
      this.assertPathMutable(path);
      if ([...this.reservedPaths.keys()].some(target => projectInScope(path, target, descendants))) throw new SessionBusyError("That project has a session operation in progress.");
      if ([...this.enteringPaths.keys()].some(target => projectInScope(path, target, descendants))) throw new SessionBusyError("A session is entering that project.");
    }
    const sessions = this.getSessions([...paths], options);
    for (const session of sessions) {
      this.assertMutable(session.sessionId);
      if (session.status !== "idle" || this.pendingWork.has(session.sessionId)) throw new SessionBusyError("Stop the current run before changing these sessions.");
    }
    for (const path of paths) {
      this.reservedPaths.set(path, descendants);
      (descendants ? this.descendantScopeGenerations : this.scopeGenerations).set(path, ++this.scopeGeneration);
    }
    let active = true;
    let archiving = false;
    let pending: Promise<unknown> | undefined;
    const members = new Set(sessions.map(session => session.sessionId));
    try {
      return await operation({ sessions, archiveAndClose: <R>(ids: readonly string[], action: () => Promise<R>) => {
        if (!active || archiving) return Promise.reject(new SessionBusyError("The session scope is inactive or changing."));
        if (ids.some(id => !members.has(id))) return Promise.reject(new Error("Session does not belong to this scope."));
        archiving = true;
        const task = (async () => {
          const selected = [...new Set(ids)].map(id => ({ sessionId: id, ...this.getSession(id) }));
          const { archives, rollback } = await this.projectSessions.prepareArchives(selected.filter(session => session.saved).map(session => session.sessionPath!));
          let result: R;
          try { result = await action(); }
          catch (error) {
            try { await rollback(); }
            catch (rollbackError) { throw new AggregateError([error, rollbackError], "Session action and archive rollback failed."); }
            throw error;
          }
          for (const session of selected) await this.sessions.close(session.sessionId);
          onArchived?.(archives);
          return result;
        })().finally(() => { archiving = false; });
        pending = task;
        return task;
      } });
    } finally {
      active = false;
      try { await pending; }
      finally { for (const path of paths) this.reservedPaths.delete(path); }
    }
  }

  constructor(
    initialRuntime: RuntimeAdapter | undefined,
    private readonly factory: RuntimeAdapterFactory,
    private readonly projectSessions = new ProjectSessionService(),
    private readonly restartService?: RestartService,
  ) {
    this.sessions = new SessionRegistry((sessionId, event) => this.emit(sessionId, event), sessionId => {
      this.deferredRelocations.delete(sessionId);
      for (const listener of this.endedListeners) listener(sessionId);
    });
    if (initialRuntime) this.sessions.add(initialRuntime);
  }

  openSessionSnapshots(): RuntimeSnapshot[] {
    return this.sessions.list().map(({ sessionId }) => this.captureSnapshot(sessionId));
  }

  openSessionIds(): string[] {
    return this.sessions.list().map((session) => session.sessionId);
  }

  sessionTheme(sessionId: string) { return this.sessions.get(sessionId).sessionTheme(); }

  /** Synchronous capture used only after asynchronous snapshot preparation. */
  captureSnapshot(sessionId: string) {
    const snapshot = this.sessions.get(sessionId).snapshot();
    return { ...snapshot, actions: this.withAppActions(snapshot.actions) };
  }

  /** Prepare a guarded capture; catalogue scans never block transcript publication. */
  async prepareSnapshot(sessionId: string) {
    if (!this.sessions.has(sessionId)) return () => undefined;
    const adapter = this.sessions.get(sessionId);
    const isCurrent = () => this.sessions.has(sessionId) && this.sessions.get(sessionId) === adapter;
    return () => {
      if (!isCurrent()) return undefined;
      const snapshot = adapter.snapshot();
      if (snapshot.sessionId !== sessionId) return undefined;
      return {
        ...snapshot,
        actions: this.withAppActions(snapshot.actions),
      };
    };
  }

  async snapshot(sessionId = this.openSessionIds()[0] ?? "") {
    const capture = await this.prepareSnapshot(sessionId);
    const snapshot = capture();
    if (!snapshot) throw new Error(`Unknown or replaced session: ${sessionId}`);
    return snapshot;
  }

  /**
   * App-level capabilities ride along with the session features the UI already
   * renders. Restart only appears when a server can genuinely replace itself,
   * so the button is never offered by a server that would stay down.
   *
   * /reload is added the same way as an application-dispatched command.
   * An extension of the same name wins,
   * because that one is what the session would actually dispatch.
   */
  private withAppActions(actions: RuntimeSnapshot["actions"]): RuntimeSnapshot["actions"] {
    const commands = actions.commands.some((command) => command.name === RELOAD_COMMAND.name)
      ? actions.commands
      : [...actions.commands, RELOAD_COMMAND].sort((left, right) => left.name.localeCompare(right.name));
    return { ...actions, features: [...actions.features, ...this.appFeatures()], commands };
  }


  /** Capabilities of the server itself, valid with or without an open session. */
  appFeatures(): WebFeature[] {
    if (!this.restartService) return [];
    return [
      {
        id: "app.restart",
        group: "app",
        kind: "action",
        title: "Restart server",
        description: "Rebuild the client and restart the Pi Chat server. Open sessions are closed.",
        state: { label: "Restart" },
      },
    ];
  }

  /** Admission check only: Pi still owns execution and steering, not this host. */
  assertMutable(sessionId: string): void {
    if (this.sessions.has(sessionId)) this.assertPathMutable(this.sessions.get(sessionId).snapshot().projectPath);
    if (this.sessionMutations.has(sessionId)) throw new SessionBusyError("Wait for the current session change to finish.");
  }

  async prompt(sessionId: string, message: string, images: ImageContent[] = [], hiddenContext?: string): Promise<string> {
    this.assertMutable(sessionId);
    if (this.sessionMutations.has(sessionId)) throw new SessionBusyError("That session is being archived. Try again when it finishes.");
    if (images.length && /^[!\/]/.test(message.trimStart())) throw new Error("Send attachments separately from shell or slash commands.");
    // Catch the fallback command here to serialize reload with session changes.
    if (this.isReloadCommand(sessionId, message)) {
      await this.reloadSession(sessionId);
      return sessionId;
    }
    if (this.sessionMutations.has(sessionId)) throw new SessionBusyError("That session is being archived. Try again when it finishes.");
    const adapter = this.sessions.get(sessionId);
    const path = adapter.snapshot().sessionPath;
    this.pendingWork.set(sessionId, (this.pendingWork.get(sessionId) ?? 0) + 1);
    try {
      if (hiddenContext) await adapter.prompt(message, images, hiddenContext);
      else await adapter.prompt(message, ...(images.length ? [images] as const : []));
      const nextSessionId = adapter.snapshot().sessionId;
      if (nextSessionId !== sessionId) this.sessions.rekey(sessionId, nextSessionId);
      // Informational slash commands and /new do not resume the old task.
      if (path && !message.trim().startsWith("/")) await this.projectSessions.restoreIfArchived?.(path);
      return nextSessionId;
    } finally {
      this.finishPendingWork(sessionId);
    }
  }

  /** Record from Pi's settled hook; never replace the runtime from inside that hook. */
  queueSessionRelocation(sessionId: string, resolveProjectPath: () => Promise<string>, signal: CancellationSignal): void {
    if (signal.aborted || !this.sessions.has(sessionId)) return;
    this.deferredRelocations.set(sessionId, { resolveProjectPath, signal });
    setImmediate(() => void this.applyDeferredRelocation(sessionId));
  }

  private finishPendingWork(sessionId: string): void {
    const count = (this.pendingWork.get(sessionId) ?? 1) - 1;
    if (count) {
      this.pendingWork.set(sessionId, count);
      return;
    }
    this.pendingWork.delete(sessionId);
    if (this.deferredRelocations.has(sessionId)) setImmediate(() => void this.applyDeferredRelocation(sessionId));
  }

  private async applyDeferredRelocation(sessionId: string): Promise<void> {
    const pending = this.deferredRelocations.get(sessionId);
    if (!pending || this.pendingWork.has(sessionId)) return;
    this.deferredRelocations.delete(sessionId);
    const { resolveProjectPath, signal } = pending;
    if (signal.aborted || !this.sessions.has(sessionId)) return;
    try {
      const projectPath = await resolveProjectPath();
      if (!signal.aborted && this.sessions.has(sessionId)) await this.relocateSession(sessionId, projectPath);
    } catch (error) {
      if (!signal.aborted && this.sessions.has(sessionId)) this.emit(sessionId, {
        type: "notification", level: "error", message: `Could not move session: ${error instanceof Error ? error.message : String(error)}`,
      });
    }
  }

  /** An extension that registers its own /reload keeps it; ours is the fallback. */
  private isReloadCommand(sessionId: string, message: string): boolean {
    const trimmed = message.trim();
    if (trimmed !== "/reload") return false;
    const registered = this.sessions.get(sessionId).snapshot().actions.commands;
    return !registered.some((command) => command.name === RELOAD_COMMAND.name);
  }

  /** Reload resources in place, preserving the session and every other tab. */
  async reloadSession(sessionId: string): Promise<void> {
    this.assertMutable(sessionId);
    if (this.sessionMutations.has(sessionId)) throw new SessionBusyError("Wait for the current session change to finish before reloading.");
    this.sessionMutations.add(sessionId);
    try {
      await this.sessions.get(sessionId).reload();
      this.emit(sessionId, {
        type: "notification",
        level: "info",
        message: "Session reloaded: extensions, commands, and settings were read again.",
      });
    } finally { this.sessionMutations.delete(sessionId); }
  }

  completeCommandArguments(sessionId: string, commandName: string, argumentPrefix: string) {
    return this.sessions.get(sessionId).completeCommandArguments(commandName, argumentPrefix);
  }

  /** Read only the named runtime; never scan the catalogue or mutate a session. */
  getSession(sessionId: string): { projectPath: string; sessionPath?: string; saved: boolean; status: "idle" | "running" | "blocked" } {
    const snapshot = this.sessions.get(sessionId).snapshot();
    return {
      projectPath: snapshot.projectPath,
      ...(snapshot.sessionPath ? { sessionPath: snapshot.sessionPath } : {}),
      saved: snapshot.sessionPath !== undefined && existsSync(snapshot.sessionPath),
      status: snapshot.prompts.length ? "blocked" : snapshot.isStreaming ? "running" : "idle",
    };
  }

  /**
   * Continue a session's conversation in another checkout, returning the
   * continuation's runtime id. Idle state is rechecked at mutation time; a
   * running or blocked session is refused without touching the active turn.
   */
  async relocateSession(sessionId: string, projectPath: string): Promise<string> {
    this.assertMutable(sessionId);
    this.assertPathMutable(projectPath);
    const target = this.canonicalPath(projectPath);
    if (this.sessionMutations.has(sessionId)) throw new SessionBusyError("Wait for the current session change to finish.");
    const adapter = this.sessions.get(sessionId);
    if (this.pendingWork.has(sessionId) || adapter.snapshot().isStreaming || adapter.snapshot().prompts.length > 0)
      throw new SessionBusyError("Stop the current run before moving this session.");
    this.sessionMutations.add(sessionId);
    try {
      this.enteringPaths.set(target, (this.enteringPaths.get(target) ?? 0) + 1);
      await adapter.moveToProject(projectPath);
      return adapter.snapshot().sessionId;
    } finally {
      this.leavePath(target);
      this.sessionMutations.delete(sessionId);
    }
  }

  readMessageImage(sessionId: string, messageId: string, index: number): ImageContent {
    return this.sessions.get(sessionId).readMessageImage(messageId, index);
  }

  abort(sessionId: string): Promise<void> {
    return this.sessions.get(sessionId).abort();
  }

  respondToPrompt(sessionId: string, promptId: string, result: UiPromptResult): void {
    this.assertMutable(sessionId);
    this.sessions.get(sessionId).respondToPrompt(promptId, result);
  }

  /** Opening an already-open saved runtime converges to its existing identity. */
  async openSession(path: string): Promise<string> {
    const open = this.sessions.findByPath(path);
    if (open) {
      this.assertMutable(open.sessionId);
      return open.sessionId;
    }
    const key = canonicalSessionPath(resolve(path));
    const pending = this.openingPaths.get(key);
    if (pending) return pending;
    const opening = this.openTab(() => this.factory.openSession(path));
    this.openingPaths.set(key, opening);
    try { return await opening; } finally { this.openingPaths.delete(key); }
  }

  async newSession(path?: string): Promise<string> {
    const requested = this.canonicalPath(path ?? homedir());
    this.assertPathMutable(requested);
    this.enteringPaths.set(requested, (this.enteringPaths.get(requested) ?? 0) + 1);
    try {
      const target = await validateProjectPath(requested);
      this.assertPathMutable(target);
      await this.projectSessions.rememberProject(target);
      return await this.openTab(() => this.factory.newSession(target));
    } finally { this.leavePath(requested); }
  }

  /** Catalogue and history are independent of local focus/navigation. */
  currentCatalogue(options: { metadataOnly?: boolean; checkoutPaths?: readonly string[] } = {}): Promise<ProjectCatalogue> {
    const projectPaths = this.sessions.list().map(({ sessionId }) => this.sessions.get(sessionId).snapshot().projectPath);
    return this.projectSessions.catalogue(undefined, { ...options, projectPaths });
  }

  async removeProject(path: string): Promise<void> {
    await this.projectSessions.removeProject(path);
  }

  async archiveSession(path: string, archived: boolean): Promise<void> {
    const open = this.sessions.findByPath(path);
    const sessionId = open?.sessionId;
    if (sessionId) this.assertMutable(sessionId);
    if (sessionId && (this.sessionMutations.has(sessionId) || this.pendingWork.has(sessionId) || this.sessions.get(sessionId).snapshot().isStreaming)) {
      throw new SessionBusyError("That session is still running or changing. Stop it before archiving it.");
    }
    if (sessionId) this.sessionMutations.add(sessionId);
    try {
      // Persist first: a failed write must not close the user's tab.
      await this.projectSessions.archive(path, archived);
      if (archived && sessionId) await this.sessions.close(sessionId);
    } finally { if (sessionId) this.sessionMutations.delete(sessionId); }
  }

  /** Closing the last tab is allowed: the browser falls back to the home screen. */
  async closeTab(sessionId: string): Promise<void> {
    this.assertMutable(sessionId);
    if (this.sessionMutations.has(sessionId)) throw new SessionBusyError("That session is being archived.");
    await this.sessions.close(sessionId);
  }

  async runFeature(message: FeatureCommand): Promise<void> {
    const sessionId = message.sessionId;
    this.assertMutable(sessionId);
    if (this.sessionMutations.has(sessionId)) throw new SessionBusyError("That session is being archived.");
    const path = this.sessions.has(sessionId) ? this.sessions.get(sessionId).snapshot().sessionPath : undefined;
    this.pendingWork.set(sessionId, (this.pendingWork.get(sessionId) ?? 0) + 1);
    try {
      await runFeatureAction(message, {
        sessions: this.sessions,
        restartService: this.restartService,
      });
      if (path && message.featureId === "session.compact") {
        await this.projectSessions.restoreIfArchived?.(path);
      }
    } finally {
      this.finishPendingWork(sessionId);
    }
  }

  subscribe(listener: (sessionId: string, event: RuntimeEvent) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }


  async dispose(): Promise<void> {
    this.listeners.clear();
    await this.sessions.dispose();
  }

  private leavePath(path: string): void {
    const count = (this.enteringPaths.get(path) ?? 1) - 1;
    if (count) this.enteringPaths.set(path, count);
    else this.enteringPaths.delete(path);
  }

  private async openTab(create: () => Promise<RuntimeAdapter>): Promise<string> {
    const generation = this.scopeGeneration;
    const adapter = await create();
    try {
      const path = this.canonicalPath(adapter.snapshot().projectPath);
      this.assertPathMutable(path);
      const scopeChanged = (this.scopeGenerations.get(path) ?? 0) > generation
        || [...this.descendantScopeGenerations].some(([root, change]) => change > generation && projectInScope(root, path, true));
      if (scopeChanged) throw new SessionBusyError("That project changed while the session was opening. Retry opening it.");
    } catch (error) {
      await adapter.dispose();
      throw error;
    }
    const { sessionId } = this.sessions.add(adapter);
    return sessionId;
  }

  private async catalogue(snapshot: RuntimeSnapshot, options: { metadataOnly?: boolean }): Promise<ProjectCatalogue> {
    return this.projectSessions.catalogue({
      id: snapshot.sessionId,
      path: snapshot.sessionPath,
      name: snapshot.sessionName,
      cwd: snapshot.projectPath,
      messageCount: snapshot.messages.filter((message) => message.role !== "tool").length,
      firstMessage: firstUserMessage(snapshot),
    }, options);
  }

  private emit(sessionId: string, event: RuntimeEvent): void {
    if (event.type === "sessionSwitch") {
      this.sessions.rekey(event.previousSessionId || sessionId, event.sessionId);
      sessionId = event.sessionId;
    }
    for (const listener of this.listeners) listener(sessionId, event);
  }
}
