import { vi } from "vitest";
import { MantineProvider, Modal, Popover } from "@mantine/core";
import { act, cleanup, fireEvent, render, screen, waitFor, type RenderResult } from "@testing-library/react";
import { createElement, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { PiClient } from "@manuelselch/pi-sdk";
import type { PluginUIHost } from "@manuelselch/pi-sdk/plugins";
import assert from "node:assert/strict";
import { worktreesUI } from "../../index.js";
import { worktreePushInspectionSchema, worktreePushValueSchema, type WorktreePushInspection } from "../../../contract.js";

type Mode = "create" | "move";
type Status = "idle" | "running" | "blocked";
type Lifecycle = "merge" | "remove";
interface Target { branch: string; base?: string }
interface Call { method: "context" | "inspect" | "inspect-push" | "push" | "create" | "move" | "retry" | "freshSession" | "merge" | "remove"; input: Record<string, unknown> }
interface LifecycleContext { targetBranch?: string; commits?: number; files?: number; sessions?: number; dirty?: "source" | "primary"; merged?: boolean; busySibling?: boolean; primary?: boolean }

function Shell({ bind }: { bind(showSearch: (query: string) => void, refreshCommands: () => void): void }) {
  const [query, setQuery] = useState<string>();
  const input = useRef<HTMLInputElement>(null);
  const workspace = worktreesUI.useWorkspace!();
  const refreshCommands = worktreesUI.useRefreshCommands!();
  useLayoutEffect(() => { bind(setQuery, refreshCommands); }, [bind, refreshCommands]);
  useLayoutEffect(() => { if (query !== undefined) input.current?.focus(); }, [query]);
  return <>
    {query !== undefined && <section aria-label="Worktree search" onKeyDown={event => { if (event.key === "Escape") setQuery(undefined); }}>
      <input ref={input} aria-label="Search commands" value={query} onChange={event => setQuery(event.target.value)} />
      <div role="listbox" aria-label="Worktree commands">{worktreesUI.commands!.map(command => <Command key={command.id} command={command} onRun={() => setQuery(undefined)} />)}</div>
    </section>}
    <Modal opened={Boolean(workspace)} title={workspace?.title} onClose={() => workspace?.onClose()} closeButtonProps={{ "aria-label": "Close" }} returnFocus={false} transitionProps={{ duration: 0 }}>
      <button aria-label="Back" onClick={() => { workspace?.onClose(); setQuery("/ worktree"); }}>Back</button>
      {workspace && createElement(worktreesUI.Workspace!)}
    </Modal>
  </>;
}

function Command({ command, onRun }: { command: NonNullable<typeof worktreesUI.commands>[number]; onRun(): void }) {
  const action = command.useAction();
  return <button role="option" aria-label={command.name} aria-disabled={Boolean(action.disabled)} disabled={Boolean(action.disabled)} onClick={() => { onRun(); action.run(); }}>
    {command.name}{action.context?.detail && <span>{action.context.detail}</span>}
  </button>;
}

/** Real plugin/Mantine components with controlled host replies; no Chat imports. */
export class WorktreeUiDriver {
  private connected = true;
  private pushInspection?: WorktreePushInspection;
  private pendingPush?: Promise<"success" | "push-rejected">;
  private releasePush?: (outcome: "success" | "push-rejected") => void;
  private showSearch?: (query: string) => void;
  private refreshCommands?: () => void;
  private sessionId = "source";
  private status: Status = "idle";
  private currentBranch = "main";
  private branches = ["main", "release/test", "feat/a-long-current-feature"];
  private failure?: "branch-in-use" | "session-initialization";
  private lifecycleFailure?: "merge-conflict";
  private contextPrimary = false;
  private inspection?: Record<string, unknown>;
  private contextUnavailable = false;
  private pendingFresh?: Promise<void>;
  private releaseFresh?: () => void;
  private composerFocusAttempts = 0;
  private readonly calls: Call[] = [];
  private readonly focused: string[] = [];
  private created: string[] = [];
  private view?: RenderResult;
  private hostValue?: PluginUIHost;

  private client(): PiClient {
    const reply = <T,>(value: T) => ({ ok: true as const, value });
    const error = () => {
      const code = this.failure!;
      this.failure = undefined;
      return { ok: false as const, error: { code, message: code === "branch-in-use" ? "Branch is already checked out." : "Setup failed. Session stays in its original checkout." } };
    };
    return {
      plugin: () => ({
        context: async (input: Record<string, unknown>) => { this.calls.push({ method: "context", input }); if (this.contextUnavailable) return { ok: false, error: { code: "workspace-unavailable", message: "Not a Git checkout." } }; return reply({ repositoryName: "project", branches: this.branches, currentBranch: this.currentBranch, defaultBase: this.currentBranch, primary: this.contextPrimary }); },
        "inspect-push": async (input: Record<string, unknown>) => { this.calls.push({ method: "inspect-push", input }); return reply(worktreePushInspectionSchema.parse(this.pushInspection ?? this.defaultPushInspection())); },
        push: async (input: Record<string, unknown>) => {
          this.calls.push({ method: "push", input });
          const snapshot = this.pushInspection ?? this.defaultPushInspection();
          const outcome = await this.pendingPush;
          if (outcome === "push-rejected") return { ok: false as const, error: { code: "push-rejected", message: "Push rejected. Fetch and review the remote before retrying." } };
          return reply(worktreePushValueSchema.parse({ remote: input["remote"] ?? snapshot.upstream?.remote ?? "origin", branch: input["setUpstream"] ? snapshot.sourceBranch : snapshot.upstream?.branch, head: snapshot.sourceHead }));
        },
        inspect: async (input: Record<string, unknown>) => { this.calls.push({ method: "inspect", input }); return reply(this.inspection ?? this.defaultInspection()); },
        merge: async (input: Record<string, unknown>) => { this.calls.push({ method: "merge", input }); return this.lifecycleFailure ? this.lifecycleError() : reply({ merged: true, removed: input["remove"] === true }); },
        remove: async (input: Record<string, unknown>) => { this.calls.push({ method: "remove", input }); return this.lifecycleFailure ? this.lifecycleError() : reply({ merged: true, removed: true }); },
        "fresh-session": async (input: Record<string, unknown>) => { this.calls.push({ method: "freshSession", input }); await this.pendingFresh; return this.failure ? error() : reply({ sessionId: "fresh-session", projectPath: input["checkout"] === "primary" ? "/primary" : "/project" }); },
        create: async (input: Record<string, unknown>) => { this.calls.push({ method: "create", input }); return this.failure ? error() : reply({ sessionId: "created", projectPath: "/worktree" }); },
        move: async (input: Record<string, unknown>) => { this.calls.push({ method: "move", input }); return this.failure ? error() : reply({ sessionId: "moved", projectPath: "/worktree" }); },
        retry: async (input: Record<string, unknown>) => { this.calls.push({ method: "retry", input }); return this.failure ? error() : reply({ sessionId: "moved", projectPath: "/worktree" }); },
      }),
    } as unknown as PiClient;
  }

  private host(): PluginUIHost {
    return {
      sessions: [{ sessionId: this.sessionId, status: this.status }],
      activeSessionId: this.sessionId,
      connected: this.connected,
      openQuickSwitcher: query => { assert.equal(query, "/ worktree"); this.showSearch!(query); },
      projectPath: "/project",
      request: async invoke => invoke(this.client()),
      createSession: async path => { this.created.push(path); return "created"; },
      focusSession: id => this.focused.push(id),
      focusComposer: () => { this.composerFocusAttempts++; screen.queryByRole("textbox", { name: "Test composer" })?.focus(); },
      useOverlayFocus: () => ({ returnFocus: false, onExitTransitionEnd: () => {} }),
    };
  }

  private tree(): ReactNode {
    const context = worktreesUI.contributions!.find(entry => entry.placement === "session.header-context")!;
    // Local shell boundary: actual command bindings and workspace, not Chat imports.
    return <MantineProvider theme={{ components: { Popover: Popover.extend({ defaultProps: { hideDetached: false } }) } }}>
      <worktreesUI.Provider host={this.hostValue!}>
        {createElement(context.Component)}
        <Shell bind={this.bindShell} />
        <textarea aria-label="Test composer" />
      </worktreesUI.Provider>
    </MantineProvider>;
  }

  private bindShell = (showSearch: (query: string) => void, refreshCommands: () => void) => {
    this.showSearch = showSearch;
    this.refreshCommands = refreshCommands;
  };

  private renderView(): void {
    this.hostValue = this.host();
    const tree = this.tree();
    if (this.view) this.view.rerender(tree);
    else this.view = render(tree);
  }

  async givenSession(session: { id: string; status: Status; branch: string }): Promise<void> {
    this.sessionId = session.id;
    this.status = session.status;
    this.currentBranch = session.branch;
    await act(async () => { this.renderView(); });
  }

  /** A fresh provider mount re-reads the context reply; state is not carried across mounts. */
  private async remount(): Promise<void> {
    this.view?.unmount();
    this.view = undefined;
    await act(async () => { this.renderView(); });
  }

  private lifecycle(): Call[] { return this.calls.filter(call => call.method !== "context" && call.method !== "inspect" && call.method !== "inspect-push"); }

  async open(mode: Mode): Promise<void> {
    await this.openActions();
    await this.chooseAction(mode === "create" ? "New worktree" : "Move session to worktree");
    await screen.findByRole("form", { name: mode === "move" ? "Move session to worktree" : "New worktree" });
  }

  private baseInput(): HTMLInputElement { return screen.getByLabelText("Base branch", { selector: "input" }) as HTMLInputElement; }
  private branchInput(): HTMLInputElement { return screen.getByLabelText("Branch name", { selector: "input" }) as HTMLInputElement; }
  private formButtons(): HTMLButtonElement[] { return [...document.querySelectorAll<HTMLButtonElement>("form button")]; }
  private submitButton(): HTMLButtonElement {
    const button = this.formButtons().find(candidate => candidate.type === "submit");
    assert(button, "The form needs a submit control");
    return button;
  }

  async setTarget(target: Target): Promise<void> {
    const branch = this.branchInput();
    fireEvent.change(branch, { target: { value: target.branch } });
    if (target.base && target.base !== this.currentBranch) {
      const base = this.baseInput();
      fireEvent.mouseDown(base);
      fireEvent.click(base);
      await waitFor(() => assert([...document.querySelectorAll<HTMLElement>('[role="option"]')].some(option => option.textContent === target.base)));
      const option = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find(candidate => candidate.textContent === target.base)!;
      fireEvent.click(option);
    }
  }

  async submit(): Promise<void> {
    await act(async () => { fireEvent.click(this.submitButton()); });
    await waitFor(() => assert.equal(this.lifecycle().length > 0, true));
  }

  async shouldRequestCreate(target: Required<Target>): Promise<void> {
    const creates = this.calls.filter(call => call.method === "create");
    assert.equal(creates.length, 1, "exactly one fresh-session operation");
    assert.equal(creates[0]!.input["branch"], target.branch);
    assert.equal(creates[0]!.input["base"], target.base);
    assert.equal(this.calls.some(call => call.method === "move"), false, "no fork request");
  }

  async shouldOfferBase(base: string): Promise<void> {
    assert.equal(this.baseInput().value, base);
  }

  async shouldHaveMinimalForm(mode: Mode): Promise<void> {
    assert(this.branchInput());
    assert(this.baseInput());
    const submit = this.submitButton();
    if (mode === "move") assert.equal(submit.getAttribute("aria-label"), "Create worktree and move session");
    else assert.equal(submit.textContent, "Create");
    assert.equal(this.formButtons().some(button => button.textContent === "Cancel"), false);
    assert.equal(document.querySelector('form [aria-label="Message Pi"]'), null);
  }

  async shouldRequestMove(target: Required<Target> & { sessionId: string }): Promise<void> {
    const moves = this.calls.filter(call => call.method === "move");
    assert.equal(moves.length, 1, "exactly one Move request");
    assert.equal(moves[0]!.input["sessionId"], target.sessionId);
    assert.equal(moves[0]!.input["branch"], target.branch);
    assert.equal(moves[0]!.input["base"], target.base);
  }

  async setSessionStatus(status: Status): Promise<void> {
    this.status = status;
    await act(async () => { this.renderView(); });
  }

  async close(): Promise<void> {
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Close" })); });
  }

  async shouldBlockSubmission(): Promise<void> {
    assert.equal(document.querySelector('[role="status"]')?.textContent, "Wait for this session to finish before moving.");
    assert.equal(this.submitButton().disabled, true);
  }

  async shouldHaveNoRequests(): Promise<void> { assert.equal(this.lifecycle().length, 0); }

  async failNextRequest(reason: "branch-in-use" | "session-initialization"): Promise<void> { this.failure = reason; }

  async shouldShowFailure(reason: "branch-in-use" | "session-initialization"): Promise<void> {
    const alert = document.querySelector('[role="alert"]');
    assert(alert, "An inline failure is expected");
    assert.match(alert.textContent ?? "", new RegExp(reason === "branch-in-use" ? "already checked out" : "Setup failed"));
  }

  async shouldRetainTarget(target: Required<Target>): Promise<void> {
    assert.equal(this.branchInput().value, target.branch);
    assert.equal(this.baseInput().value, target.base);
  }

  async shouldNotNavigate(): Promise<void> { assert.equal(this.focused.length, 0); assert.equal(this.created.length, 0); }

  async retry(): Promise<void> {
    await act(async () => { fireEvent.click(this.submitButton()); });
    await waitFor(() => assert.equal(this.calls.some(call => call.method === "retry"), true));
  }

  async shouldRequestEntryRetryOnly(): Promise<void> {
    assert.equal(this.calls.filter(call => call.method === "retry").length, 1);
    assert.equal(this.calls.filter(call => call.method === "move").length, 1, "no second checkout-creation request");
    assert.equal(this.calls.filter(call => call.method === "create").length, 0);
  }

  async shouldBeClosed(): Promise<void> {
    await waitFor(() => assert.equal(screen.queryByLabelText("Branch name", { selector: "input" }) === null, true));
  }

  async openActions(): Promise<void> {
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Worktree actions" })); });
    await screen.findByRole("listbox", { name: "Worktree commands" });
    assert.equal((screen.getByRole("textbox", { name: "Search commands" }) as HTMLInputElement).value, "/ worktree");
  }

  async chooseAction(action: string): Promise<void> {
    await act(async () => { fireEvent.click(screen.getByRole("option", { name: action })); });
    if (action === "Move session to worktree") await screen.findByRole("form", { name: action });
  }

  async shouldShowActions(actions: readonly string[]): Promise<void> {
    assert.deepEqual(screen.getAllByRole("option").map(item => item.getAttribute("aria-label")), actions);
  }

  async shouldHaveUnavailableActions(actions: readonly string[]): Promise<void> {
    for (const action of actions) assert.equal((screen.getByRole("option", { name: action }) as HTMLButtonElement).disabled, true);
  }

  async shouldHaveAvailableActions(actions: readonly string[]): Promise<void> {
    for (const action of actions) assert.equal((screen.getByRole("option", { name: action }) as HTMLButtonElement).disabled, false);
  }

  async shouldHaveNoOpenForm(): Promise<void> { assert.equal(screen.queryByRole("form") === null, true); }
  async shouldHaveNoOpenActions(): Promise<void> { await waitFor(() => assert.equal(screen.queryByRole("listbox") === null, true)); }
  async dismissActions(): Promise<void> {
    await act(async () => { fireEvent.keyDown(screen.getByRole("listbox"), { key: "Escape" }); });
  }

  async shouldRequestFreshSession(checkout: "current" | "primary"): Promise<void> {
    assert.deepEqual(this.lifecycle(), [{ method: "freshSession", input: { sessionId: "source", checkout } }]);
    assert.equal(this.created.length, 0, "creation goes through the captured-session plugin operation");
  }

  async shouldFocusFreshSession(): Promise<void> { await waitFor(() => assert.deepEqual(this.focused, ["fresh-session"])); }
  async failNextFreshSession(): Promise<void> { this.failure = "session-initialization"; }
  async shouldShowFreshSessionFailure(): Promise<void> { assert.match((await screen.findByRole("alert")).textContent ?? "", /Setup failed/); }

  async givenUnavailableCheckoutContext(): Promise<void> {
    this.contextUnavailable = true;
    await this.givenSession({ id: "non-git", status: "idle", branch: "" });
  }

  async shouldHaveNoOpenDialog(): Promise<void> { assert.equal(screen.queryByRole("dialog") === null, true); }
  async shouldHaveNoFreshSessionFailure(): Promise<void> { assert.equal(screen.queryByRole("alert") === null, true); }

  async deferFreshSession(): Promise<void> {
    this.pendingFresh = new Promise(resolve => { this.releaseFresh = resolve; });
  }

  async completeFreshSession(fails = false): Promise<void> {
    if (fails) this.failure = "session-initialization";
    await act(async () => { this.releaseFresh!(); await this.pendingFresh; });
  }

  async switchCreationToSearch(): Promise<void> {
    vi.useFakeTimers();
    try {
      const button = screen.getByRole("button", { name: "Worktree actions" });
      await act(async () => { fireEvent.mouseDown(button); fireEvent.mouseUp(button); fireEvent.click(button); });
      await act(async () => { await vi.advanceTimersByTimeAsync(7000); });
    } finally { vi.useRealTimers(); }
  }

  async shouldKeepSearchFocus(): Promise<void> {
    const search = await screen.findByRole("textbox", { name: "Search commands" });
    assert.equal(document.activeElement, search, "Keyboard focus stays in search");
    assert.equal(this.composerFocusAttempts, 0, "Opening search cancels pending composer restoration");
  }

  private defaultInspection(): Record<string, unknown> {
    return {
      primary: false, sourceBranch: this.currentBranch, targetBranch: "main", commits: 1, files: 1,
      dirtySource: false, dirtyTarget: false, merged: true, sessions: 1, busy: false,
      expected: { sourcePath: "/worktree", sourceHead: "source-head", targetPath: "/project", targetBranch: "main", targetHead: "target-head" },
    };
  }

  private lifecycleError() {
    const code = this.lifecycleFailure!;
    this.lifecycleFailure = undefined;
    return { ok: false as const, error: { code, message: "Merge conflicts were aborted. The target is unchanged; the worktree and sessions are kept." } };
  }

  private dialog(): HTMLElement {
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]');
    assert(dialog, "A lifecycle confirmation is expected");
    return dialog;
  }

  private async settleDialog(): Promise<void> {
    await waitFor(() => assert.equal(screen.queryByText("Reading the checkout…") === null, true));
  }

  async givenLifecycleContext(context: LifecycleContext): Promise<void> {
    this.contextPrimary = context.primary ?? false;
    this.inspection = {
      ...this.defaultInspection(),
      primary: this.contextPrimary,
      targetBranch: context.targetBranch ?? "main",
      commits: context.commits ?? 1,
      files: context.files ?? 1,
      dirtySource: context.dirty === "source",
      dirtyTarget: context.dirty === "primary",
      merged: context.merged ?? true,
      sessions: context.sessions ?? 1,
      busy: context.busySibling ?? false,
    };
    (this.inspection["expected"] as Record<string, unknown>)["targetBranch"] = context.targetBranch ?? "main";
    await this.remount();
  }

  async openLifecycle(action: Lifecycle): Promise<void> {
    await this.openActions();
    await this.chooseAction(action === "merge" ? "Merge worktree" : "Remove worktree");
    await screen.findByRole("dialog");
    await this.settleDialog();
  }

  async shouldShowMergeSummary(summary: { source: string; target: string; commits: number; files: number }): Promise<void> {
    const text = this.dialog().textContent ?? "";
    assert.match(text, new RegExp(summary.source.replace(/[/\\]/g, "\\$&")), "the source branch is shown");
    assert.match(text, new RegExp(summary.target.replace(/[/\\]/g, "\\$&")), "the target branch is shown");
    assert.match(text, new RegExp(`${summary.commits} commits, ${summary.files} files`), "the change summary is shown");
  }

  async shouldExplainLifecycleConsequence(scope: "current-session-home" | "all-sessions-home"): Promise<void> {
    const text = this.dialog().textContent ?? "";
    if (scope === "current-session-home") {
      assert.match(text, /archived and closed/);
      assert.match(text, /return Home/);
      assert.match(text, /other sessions stay/);
      return;
    }
    assert.match(text, /archives and closes all/);
    assert.match(text, /returns Home/);
    assert.match(text, /branch and saved conversations are kept/);
  }

  private confirmButton(): HTMLButtonElement {
    const labels = ["Merge & remove", "Merge", "Remove"];
    for (const label of labels) {
      const button = [...this.dialog().querySelectorAll<HTMLButtonElement>("button")].find(candidate => candidate.textContent === label);
      if (button) return button;
    }
    throw new Error("The confirmation needs an action button");
  }

  async confirmLifecycle(): Promise<void> {
    await act(async () => { fireEvent.click(this.confirmButton()); });
  }

  async shouldRequestLifecycle(action: Lifecycle, input: { sessionId: string; remove?: boolean; discard?: boolean }): Promise<void> {
    const calls = this.calls.filter(call => call.method === action);
    assert.equal(calls.length, 1, `exactly one ${action} request`);
    const request = calls[0]!.input;
    assert.equal(request["sessionId"], input.sessionId);
    if (input.remove !== undefined) assert.equal(request["remove"], input.remove);
    if (input.discard !== undefined) assert.equal(request["discard"], input.discard);
    assert.deepEqual(request["expected"], this.inspection!["expected"], "the confirmed checkout identity is sent");
    assert.equal(this.calls.some(call => call.method === "create" || call.method === "freshSession"), false, "no session is created");
  }

  /** Success closes the confirmation and never opens or selects another session. */
  async shouldCompleteWithoutSession(): Promise<void> {
    await waitFor(() => assert.equal(screen.queryByRole("dialog") === null, true));
    assert.deepEqual(this.focused, [], "no session is selected");
    assert.deepEqual(this.created, [], "no session is created");
  }

  async setRemoveAfterMerge(remove: boolean): Promise<void> {
    const checkbox = screen.getByRole("checkbox", { name: "Remove worktree after merging" }) as HTMLInputElement;
    if (checkbox.checked !== remove) await act(async () => { fireEvent.click(checkbox); });
  }

  async shouldWarnAboutUnmergedWork(): Promise<void> {
    assert.match(this.dialog().textContent ?? "", /Not merged into/);
  }

  async shouldBlockLifecycleConfirmation(): Promise<void> {
    assert.equal(this.confirmButton().disabled, true);
  }

  async consentToDiscard(): Promise<void> {
    await act(async () => { fireEvent.click(screen.getByRole("checkbox", { name: "Permanently discard these changes" })); });
  }

  async shouldExplainLifecycleBlock(risk: "source-dirty" | "primary-dirty" | "busy-sibling"): Promise<void> {
    const text = this.dialog().textContent ?? "";
    if (risk === "source-dirty") assert.match(text, /worktree has uncommitted changes/);
    else if (risk === "primary-dirty") assert.match(text, /primary checkout has uncommitted changes/);
    else assert.match(text, /session in this worktree is working/);
  }

  async failNextLifecycleRequest(code: "merge-conflict"): Promise<void> { this.lifecycleFailure = code; }

  async shouldShowLifecycleFailure(code: "merge-conflict"): Promise<void> {
    const alert = await screen.findByRole("alert");
    assert.match(alert.textContent ?? "", code === "merge-conflict" ? /conflicts/i : new RegExp(code));
  }

  async dismissLifecycle(): Promise<void> {
    await act(async () => { fireEvent.keyDown(document.body, { key: "Escape" }); });
    await waitFor(() => assert.equal(screen.queryByRole("dialog") === null, true));
  }

  async dispose(): Promise<void> {
    cleanup();
    this.view = undefined;
  }

  private defaultPushInspection(): WorktreePushInspection {
    const upstream = { remote: "origin", branch: this.currentBranch };
    return { sourcePath: "/worktree", sourceHead: "source-head", sourceBranch: this.currentBranch, remotes: ["origin"], upstream, ahead: 3, upToDate: false, busy: false,
      expected: { sourcePath: "/worktree", sourceHead: "source-head", sourceBranch: this.currentBranch, upstream, remoteConfiguration: "remote-fingerprint" } };
  }

  async givenPushContext(context: { upstream?: string; ahead?: number; remotes?: readonly string[] }): Promise<void> {
    const upstream = context.upstream ? { remote: context.upstream.split("/")[0]!, branch: context.upstream.slice(context.upstream.indexOf("/") + 1) } : null;
    const snapshot = this.defaultPushInspection();
    this.pushInspection = worktreePushInspectionSchema.parse({ ...snapshot, upstream, ahead: context.ahead ?? null, upToDate: context.ahead === 0, remotes: context.remotes ?? ["origin"], expected: { ...snapshot.expected, upstream } });
    await this.remount();
  }

  async deferPushReply(): Promise<void> {
    this.pendingPush = new Promise(resolve => { this.releasePush = resolve; });
  }

  async runWorktreeCommand(action: "push"): Promise<void> {
    await this.openActions();
    await this.chooseAction({ push: "Push branch" }[action]);
  }

  async shouldShowPushProgress(upstream: string): Promise<void> {
    await waitFor(() => assert.equal(screen.getByRole("status").textContent, `Pushing to ${upstream}…`));
  }

  async shouldHavePushRequestCount(count: number): Promise<void> {
    const calls = this.calls.filter(call => call.method === "push");
    assert.equal(calls.length, count);
    for (const call of calls) {
      assert.equal(call.input["sessionId"], "source", "Push uses the captured session");
      assert.deepEqual(call.input["expected"], this.pushInspection!.expected, "Push sends the inspected checkout identity");
      if (this.pushInspection!.upstream) {
        assert.equal(call.input["setUpstream"], false);
        assert.equal(call.input["remote"], undefined, "configured upstream is not overridden");
      }
    }
  }

  async shouldBlockDuplicatePush(): Promise<void> {
    const count = this.calls.filter(call => call.method === "push").length;
    assert.equal(screen.queryByRole("button", { name: /^(Push|Retry push|Push & set upstream)$/ }), null, "progress has no submit control");
    // Reinvoke through the shell search entry without closing the in-flight workspace.
    await act(async () => { this.hostValue!.openQuickSwitcher("/ worktree"); });
    await this.chooseAction("Push branch");
    await this.shouldHavePushRequestCount(count);
    // The branch button must not release the same pending operation lock either.
    await this.openActions();
    await this.chooseAction("Push branch");
    await this.shouldHavePushRequestCount(count);
  }

  async completePushReply(outcome: "success" | "push-rejected"): Promise<void> {
    await act(async () => { this.releasePush!(outcome); await this.pendingPush; });
    this.pendingPush = undefined;
  }

  async shouldShowPushSuccess(upstream: string): Promise<void> {
    await waitFor(() => assert.equal(screen.getByRole("status").textContent, `Up to date with ${upstream}.`));
  }

  async choosePushRemote(remote: string): Promise<void> {
    const input = screen.getByRole("combobox", { name: "Remote" });
    await act(async () => { fireEvent.click(input); });
    await act(async () => { fireEvent.click(await screen.findByRole("option", { name: remote })); });
  }

  async shouldExplainPushUpstream(upstream: string): Promise<void> {
    assert(screen.getByText(`First push sets ${upstream} as upstream.`));
  }

  async confirmPush(): Promise<void> {
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: /^(Push|Retry push|Push & set upstream)$/ })); });
  }

  async shouldRequestPush(input: { sessionId: string; remote: string; setUpstream: boolean }): Promise<void> {
    const calls = this.calls.filter(call => call.method === "push");
    assert.equal(calls.length, 1);
    assert.deepEqual(calls[0]!.input, { ...input, expected: this.pushInspection!.expected });
  }

  async changePushConsentContext(field: "remote-configuration" | "head" | "path" | "upstream"): Promise<void> {
    const snapshot = structuredClone(this.pushInspection!);
    if (field === "remote-configuration") snapshot.expected.remoteConfiguration = "replacement-remote-configuration";
    if (field === "head") snapshot.sourceHead = snapshot.expected.sourceHead = "new-head";
    if (field === "path") snapshot.sourcePath = snapshot.expected.sourcePath = "/different-checkout";
    if (field === "upstream") snapshot.upstream = snapshot.expected.upstream = { remote: "review", branch: "other" };
    this.pushInspection = snapshot;
    await act(async () => { this.refreshCommands!(); });
  }

  async shouldRejectChangedPushConsent(): Promise<void> {
    assert.match((await screen.findByRole("alert")).textContent ?? "", /changed/i);
    await this.shouldHavePushRequestCount(0);
  }

  async shouldShowPushRejection(): Promise<void> {
    assert.match((await screen.findByRole("alert")).textContent ?? "", /Push rejected/);
    assert(screen.getByRole("button", { name: "Retry push" }));
  }

  async givenPushUnavailable(reason: "no-remote" | "detached-head" | "up-to-date" | "session-busy" | "disconnected"): Promise<void> {
    this.pushInspection = this.defaultPushInspection();
    if (reason === "no-remote") this.pushInspection.remotes = [];
    if (reason === "detached-head") {
      this.pushInspection.sourceBranch = null;
      this.pushInspection.expected.sourceBranch = null;
    }
    if (reason === "up-to-date") { this.pushInspection.ahead = 0; this.pushInspection.upToDate = true; }
    if (reason === "session-busy") this.status = "running";
    if (reason === "disconnected") this.connected = false;
    await this.remount();
  }

  async shouldHaveDisabledPushCommand(reason: string): Promise<void> {
    // Disconnected header is disabled; the shell keyboard entry can still list commands.
    if (!this.connected) await act(async () => { this.hostValue!.openQuickSwitcher("/ worktree"); });
    else await this.openActions();
    const explanations: Record<string, string> = { "no-remote": "No remote", "detached-head": "Detached HEAD", "up-to-date": "Up to date", "session-busy": "Session working", disconnected: "Disconnected" };
    const command = screen.getByRole("option", { name: "Push branch" }) as HTMLButtonElement;
    assert.equal(command.disabled, true);
    assert.match(command.textContent ?? "", new RegExp(explanations[reason]!));
    await act(async () => { fireEvent.click(command); });
  }

  async shouldHaveNoStalePushResult(): Promise<void> {
    assert.equal(screen.queryByRole("dialog"), null);
    assert.equal(screen.queryByRole("status"), null);
    assert.equal(screen.queryByRole("alert"), null);
    await this.shouldHavePushRequestCount(1);
  }
}
