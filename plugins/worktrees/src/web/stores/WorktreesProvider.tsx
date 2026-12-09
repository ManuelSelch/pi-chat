import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { PiClient } from "@manuelselch/pi-sdk";
import type { PluginUIHost } from "@manuelselch/pi-sdk/plugins";
import { worktreesContract, type WorktreeErrorCode } from "../../contract.js";

export type WorktreeMode = "create" | "move";
export interface WorktreeFailure { code: WorktreeErrorCode; message: string }

interface WorktreesValue {
  host: PluginUIHost;
  sessionId: string;
  mode: WorktreeMode | undefined;
  branch: string;
  base: string;
  branches: readonly string[];
  currentBranch: string;
  loading: boolean;
  submitting: boolean;
  failure: WorktreeFailure | undefined;
  sessionFailure: WorktreeFailure | undefined;
  /** A failed entry can only be retried; the worktree already exists. */
  recovery: boolean;
  busy: boolean;
  open(mode: WorktreeMode): void;
  close(): void;
  dismiss(): void;
  setBranch(branch: string): void;
  setBase(base: string): void;
  submit(): void;
  retry(): void;
  freshSession(checkout: "current" | "primary"): void;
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
  const [mode, setMode] = useState<WorktreeMode>();
  const [branch, setBranch] = useState("");
  const [base, setBase] = useState("");
  const [branches, setBranches] = useState<readonly string[]>([]);
  const [currentBranch, setCurrentBranch] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [failure, setFailure] = useState<WorktreeFailure>();
  const [sessionFailure, setSessionFailure] = useState<WorktreeFailure>();
  const [recovery, setRecovery] = useState(false);
  const sessionId = host.activeSessionId ?? "";
  const status = host.sessions.find(session => session.sessionId === sessionId)?.status ?? "idle";
  const busy = mode === "move" && status !== "idle";
  const focusTimer = useRef<number | undefined>(undefined);
  const freshOperation = useRef(0);
  const freshPending = useRef(false);
  const cancelFocusRestore = useCallback(() => {
    window.clearTimeout(focusTimer.current);
    focusTimer.current = undefined;
  }, []);

  useLayoutEffect(() => {
    freshOperation.current++;
    setSessionFailure(undefined);
    if (freshPending.current) {
      freshPending.current = false;
      setSubmitting(false);
    }
  }, [sessionId]);
  useEffect(() => () => { freshOperation.current++; cancelFocusRestore(); }, [cancelFocusRestore]);

  const loadContext = useCallback(async (target: string) => {
    setLoading(true);
    try {
      const result = await host.request(client => client.plugin(worktreesContract).context({ sessionId: target }));
      if (result.ok) {
        setBranches(result.value.branches);
        setCurrentBranch(result.value.currentBranch);
        setBase(result.value.defaultBase);
      } else setFailure(result.error);
    } catch (error) {
      setFailure({ code: "workspace-unavailable", message: reason(error) });
    } finally { setLoading(false); }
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
  }, [mode, branch, base, busy, submitting, host, sessionId]);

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
    freshPending.current = true;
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
      if (freshOperation.current === operation) {
        freshPending.current = false;
        setSubmitting(false);
      }
    }
  }, [sessionId, submitting, host, focusComposerSoon]);

  const value = useMemo<WorktreesValue>(() => ({
    host, sessionId, mode, branch, base, branches, currentBranch, loading, submitting, failure, sessionFailure, recovery, busy,
    open, close, dismiss, setBranch, setBase, submit: () => void submit(), retry: () => void retry(), freshSession: checkout => void freshSession(checkout), focusComposer: () => host.focusComposer(),
  }), [host, sessionId, mode, branch, base, branches, currentBranch, loading, submitting, failure, sessionFailure, recovery, busy, open, close, dismiss, submit, retry, freshSession]);
  return <WorktreesContext.Provider value={value}>{children}</WorktreesContext.Provider>;
}
