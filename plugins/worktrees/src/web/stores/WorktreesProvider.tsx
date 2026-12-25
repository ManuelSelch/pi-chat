import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { PiClient } from "@manuelselch/pi-sdk";
import type { PluginUIHost } from "@manuelselch/pi-sdk/plugins";
import { WorktreeLauncher } from "../components/WorktreeLauncher.js";
import { useBranchPush } from "./use-branch-push.js";
import { worktreesContract, type WorktreeErrorCode, type WorktreeInspection } from "../../contract.js";

export type WorktreeMode = "create" | "move";
export type WorktreeLifecycleAction = "merge" | "remove";
export interface WorktreeFailure { code: WorktreeErrorCode; message: string }

interface WorktreesValue {
  host: PluginUIHost;
  push: ReturnType<typeof useBranchPush>;
  repository: string;
  sessionId: string;
  mode: WorktreeMode | undefined;
  branch: string;
  base: string;
  branches: readonly string[];
  currentBranch: string;
  /** The captured session already runs in the primary checkout. */
  primary: boolean;
  loading: boolean;
  submitting: boolean;
  failure: WorktreeFailure | undefined;
  sessionFailure: WorktreeFailure | undefined;
  /** A failed entry can only be retried; the worktree already exists. */
  recovery: boolean;
  busy: boolean;
  lifecycle: WorktreeLifecycleAction | undefined;
  details: WorktreeInspection | undefined;
  lifecycleFailure: WorktreeFailure | undefined;
  discard: boolean;
  lifecycleBlocked: boolean;
  refreshContext(): void;
  open(mode: WorktreeMode): void;
  openLauncher(query?: string): void;
  close(): void;
  dismiss(): void;
  setBranch(branch: string): void;
  setBase(base: string): void;
  submit(): void;
  submitArgument(mode: WorktreeMode, branch: string): Promise<void>;
  retry(): void;
  freshSession(checkout: "current" | "primary"): void;
  openLifecycle(action: WorktreeLifecycleAction): void;
  dismissLifecycle(): void;
  setDiscard(value: boolean): void;
  submitLifecycle(): void;
  /** Deferred until the closing popover has released focus. */
  focusComposer(): void;
}

const WorktreesContext = createContext<WorktreesValue | undefined>(undefined);

export function useWorktrees(): WorktreesValue {
  const value = useContext(WorktreesContext);
  if (!value) throw new Error("Worktrees UI requires its provider");
  return value;
}

function reason(error: unknown): string {
  return error instanceof Error && error.message.trim() ? error.message : "The worktree operation failed.";
}

export function WorktreesProvider({ host, children }: { host: PluginUIHost; children: ReactNode }) {
  const push = useBranchPush(host);
  const [launcher, setLauncher] = useState<{ query?: string }>();
  const openLauncher = useCallback((query?: string) => setLauncher({ query }), []);
  const lastProject = useRef<string>(undefined);
  useLayoutEffect(() => {
    if (host.activeSessionId && host.projectPath) lastProject.current = host.projectPath;
  }, [host.activeSessionId, host.projectPath]);
  const [repository, setRepository] = useState("");
  const [mode, setMode] = useState<WorktreeMode>();
  const [branch, setBranch] = useState("");
  const [base, setBase] = useState("");
  const [branches, setBranches] = useState<readonly string[]>([]);
  const [currentBranch, setCurrentBranch] = useState("");
  const [primary, setPrimary] = useState(false);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [failure, setFailure] = useState<WorktreeFailure>();
  const [sessionFailure, setSessionFailure] = useState<WorktreeFailure>();
  const [recovery, setRecovery] = useState(false);
  const [lifecycle, setLifecycle] = useState<WorktreeLifecycleAction>();
  const [details, setDetails] = useState<WorktreeInspection>();
  const [lifecycleFailure, setLifecycleFailure] = useState<WorktreeFailure>();
  const [discard, setDiscard] = useState(false);
  const sessionId = host.activeSessionId ?? "";
  const status = host.sessions.find(session => session.sessionId === sessionId)?.status ?? "idle";
  const busy = mode === "move" && status !== "idle";
  const focusTimer = useRef<number | undefined>(undefined);
  const freshOperation = useRef(0);
  const lifecycleOperation = useRef(0);
  const contextOperation = useRef(0);
  const launcherOperation = useRef(0);
  const launcherPending = useRef(false);
  const launcherRecovery = useRef(new Map<string, { mode: WorktreeMode; branch: string }>());
  const cancelFocusRestore = useCallback(() => {
    window.clearTimeout(focusTimer.current);
    focusTimer.current = undefined;
  }, []);

  useLayoutEffect(() => {
    freshOperation.current++;
    lifecycleOperation.current++;
    contextOperation.current++;
    launcherOperation.current++;
    setRepository("");
    setCurrentBranch("");
    setSessionFailure(undefined);
    setMode(undefined);
    setFailure(undefined);
    setRecovery(false);
    setLifecycle(undefined);
    setDetails(undefined);
    setLifecycleFailure(undefined);
    if (!launcherPending.current) setSubmitting(false);
  }, [sessionId]);
  useEffect(() => () => { freshOperation.current++; lifecycleOperation.current++; contextOperation.current++; launcherOperation.current++; cancelFocusRestore(); }, [cancelFocusRestore]);

  const loadContext = useCallback(async (target: string) => {
    const operation = ++contextOperation.current;
    setLoading(true);
    try {
      const result = await host.request(client => client.plugin(worktreesContract).context({ sessionId: target }));
      if (operation !== contextOperation.current) return;
      if (result.ok) {
        setRepository(result.value.repositoryName);
        setBranches(result.value.branches);
        setCurrentBranch(result.value.currentBranch);
        setBase(result.value.defaultBase);
        setPrimary(result.value.primary);
      } else setFailure(result.error);
    } catch (error) {
      if (operation === contextOperation.current) setFailure({ code: "workspace-unavailable", message: reason(error) });
    } finally { if (operation === contextOperation.current) setLoading(false); }
  }, [host]);

  const loadedFor = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!sessionId || loadedFor.current === sessionId) return;
    loadedFor.current = sessionId;
    void loadContext(sessionId);
  }, [sessionId, loadContext]);

  const open = useCallback((next: WorktreeMode) => {
    if (!sessionId) return;
    cancelFocusRestore();
    setMode(next);
    setFailure(undefined);
    setSessionFailure(undefined);
    setRecovery(false);
    setBranch("");
    setBase(currentBranch);
    void loadContext(sessionId);
  }, [loadContext, sessionId, currentBranch, cancelFocusRestore]);

  // Mantine restores focus to the trigger; retry until its exit has released the composer.
  const focusComposerSoon = useCallback(() => {
    cancelFocusRestore();
    let attempts = 0;
    const attempt = () => {
      host.focusComposer();
      if (++attempts < 40) focusTimer.current = window.setTimeout(attempt, 150);
    };
    focusTimer.current = window.setTimeout(attempt, 150);
  }, [host, cancelFocusRestore]);
  const dismiss = useCallback(() => { cancelFocusRestore(); setMode(undefined); setFailure(undefined); setSessionFailure(undefined); setRecovery(false); }, [cancelFocusRestore]);
  const close = useCallback(() => { dismiss(); focusComposerSoon(); }, [dismiss, focusComposerSoon]);

  const submit = useCallback(async () => {
    if (!mode || !branch.trim() || !base || busy || submitting) return;
    setSubmitting(true);
    setFailure(undefined);
    try {
      const invoke = (client: PiClient) => mode === "create"
        ? client.plugin(worktreesContract).create({ sessionId, branch: branch.trim(), base })
        : client.plugin(worktreesContract).move({ sessionId, branch: branch.trim(), base });
      const result = await host.request(invoke);
      if (!result.ok) {
        setFailure(result.error);
        setRecovery(result.error.code === "session-initialization");
        return;
      }
      host.focusSession(result.value.sessionId);
      setMode(undefined);
      focusComposerSoon();
    } catch (error) {
      setFailure({ code: "session-initialization", message: reason(error) });
      setRecovery(true);
    } finally { setSubmitting(false); }
  }, [mode, branch, base, busy, submitting, host, sessionId, focusComposerSoon]);

  const submitArgument = useCallback(async (next: WorktreeMode, name: string) => {
    if (!sessionId || !host.connected || submitting || launcherPending.current) throw new Error("This action is not available.");
    if (next === "move" && status !== "idle") throw new Error("Wait for this session to finish before moving.");
    const branch = name.trim();
    if (!branch) throw new Error("Enter a branch name.");
    const recovery = launcherRecovery.current.get(sessionId);
    if (recovery && (recovery.mode !== next || recovery.branch !== branch)) throw new Error(`Retry ${recovery.branch} first; its checkout was already created.`);
    const generation = launcherOperation.current;
    launcherPending.current = true;
    setSubmitting(true);
    try {
      const result = await host.request(client => {
        const api = client.plugin(worktreesContract);
        if (recovery) return api.retry({ sessionId });
        if (next === "create") return api.create({ sessionId, branch, base: "refs/heads/main" });
        if (!currentBranch) throw new Error("The current branch is not available yet.");
        return api.move({ sessionId, branch, base: currentBranch });
      });
      if (!result.ok) {
        if (result.error.code === "session-initialization") launcherRecovery.current.set(sessionId, { mode: next, branch });
        throw new Error(result.error.message);
      }
      launcherRecovery.current.delete(sessionId);
      if (launcherOperation.current === generation) host.focusSession(result.value.sessionId);
    } finally {
      launcherPending.current = false;
      setSubmitting(false);
    }
  }, [host, sessionId, currentBranch, status, submitting]);

  const retry = useCallback(async () => {
    if (!recovery || !mode || submitting) return;
    setSubmitting(true);
    try {
      const result = await host.request(client => client.plugin(worktreesContract).retry({ sessionId }));
      if (!result.ok) {
        setFailure(result.error);
        setRecovery(result.error.code === "session-initialization");
        return;
      }
      setFailure(undefined);
      setRecovery(false);
      setMode(undefined);
      focusComposerSoon();
    } catch (error) {
      setFailure({ code: "session-initialization", message: reason(error) });
    } finally { setSubmitting(false); }
  }, [recovery, mode, submitting, host, sessionId, focusComposerSoon]);

  const freshSession = useCallback(async (checkout: "current" | "primary") => {
    if (!sessionId || submitting) return;
    const operation = ++freshOperation.current;
    setSubmitting(true);
    setSessionFailure(undefined);
    try {
      const result = await host.request(client => client.plugin(worktreesContract)["fresh-session"]({ sessionId, checkout }));
      if (freshOperation.current !== operation) return;
      if (!result.ok) {
        setSessionFailure(result.error);
        return;
      }
      host.focusSession(result.value.sessionId);
      focusComposerSoon();
    } catch (error) {
      if (freshOperation.current === operation) setSessionFailure({ code: "session-initialization", message: reason(error) });
    } finally {
      if (freshOperation.current === operation) setSubmitting(false);
    }
  }, [sessionId, submitting, host, focusComposerSoon]);

  const lifecycleBlocked = !details || submitting || details.busy
    || (lifecycle === "merge" ? details.dirtySource || details.dirtyTarget : details.dirtySource && !discard);

  const openLifecycle = useCallback(async (action: WorktreeLifecycleAction) => {
    if (!sessionId) return;
    cancelFocusRestore();
    const operation = ++lifecycleOperation.current;
    setLifecycle(action);
    setDetails(undefined);
    setLifecycleFailure(undefined);
    setDiscard(false);
    setSubmitting(true);
    try {
      const result = await host.request(client => client.plugin(worktreesContract).inspect({ sessionId }));
      if (lifecycleOperation.current !== operation) return;
      if (result.ok) setDetails(result.value);
      else setLifecycleFailure(result.error);
    } catch (error) {
      if (lifecycleOperation.current === operation) setLifecycleFailure({ code: "workspace-unavailable", message: reason(error) });
    } finally {
      if (lifecycleOperation.current === operation) setSubmitting(false);
    }
  }, [host, sessionId, cancelFocusRestore]);

  const dismissLifecycle = useCallback(() => {
    lifecycleOperation.current++;
    setLifecycle(undefined);
    setDetails(undefined);
    setLifecycleFailure(undefined);
    setDiscard(false);
    setSubmitting(false);
  }, []);

  const submitLifecycle = useCallback(async () => {
    if (!lifecycle || !details || lifecycleBlocked) return;
    const operation = ++lifecycleOperation.current;
    const action = lifecycle;
    const expected = details.expected;
    setSubmitting(true);
    setLifecycleFailure(undefined);
    try {
      const result = action === "merge"
        ? await host.request(client => client.plugin(worktreesContract).merge({ sessionId, remove: false, expected }))
        : await host.request(client => client.plugin(worktreesContract).remove({ sessionId, discard, expected }));
      if (lifecycleOperation.current !== operation) return;
      if (!result.ok) {
        setLifecycleFailure(result.error);
        return;
      }
      setLifecycle(undefined);
      setDetails(undefined);
    } catch (error) {
      if (lifecycleOperation.current === operation) setLifecycleFailure({ code: "git-failed", message: reason(error) });
    } finally {
      if (lifecycleOperation.current === operation) setSubmitting(false);
    }
  }, [lifecycle, details, lifecycleBlocked, host, sessionId, discard]);

  const value = useMemo<WorktreesValue>(() => ({
    host, push, repository, sessionId, mode, branch, base, branches, currentBranch, primary, loading, submitting, failure, sessionFailure, recovery, busy,
    lifecycle, details, lifecycleFailure, discard, lifecycleBlocked,
    refreshContext: () => { if (sessionId) void loadContext(sessionId); },
    open, openLauncher, close, dismiss, setBranch, setBase, submitArgument, submit: () => void submit(), retry: () => void retry(), freshSession: checkout => void freshSession(checkout),
    openLifecycle: action => void openLifecycle(action), dismissLifecycle, setDiscard, submitLifecycle: () => void submitLifecycle(),
    focusComposer: () => host.focusComposer(),
  }), [host, push, repository, sessionId, mode, branch, base, branches, currentBranch, primary, loading, submitting, failure, sessionFailure, recovery, busy,
    lifecycle, details, lifecycleFailure, discard, lifecycleBlocked, loadContext, open, openLauncher, close, dismiss, submitArgument, submit, retry, freshSession, openLifecycle, dismissLifecycle, submitLifecycle]);
  return <WorktreesContext.Provider value={value}>{children}
    {launcher && <WorktreeLauncher host={host} initialProjectPath={lastProject.current} fromSearch={launcher.query !== undefined}
      onDone={() => setLauncher(undefined)} onClose={() => {
        setLauncher(undefined);
        if (launcher.query !== undefined) host.openQuickSwitcher(launcher.query);
      }}/>}
  </WorktreesContext.Provider>;
}
