import { vi } from "vitest";
import { MantineProvider, Menu, Popover } from "@mantine/core";
import { act, cleanup, fireEvent, render, screen, waitFor, type RenderResult } from "@testing-library/react";
import { createElement, type ReactNode } from "react";
import type { PiClient } from "@manuelselch/pi-sdk";
import type { PluginUIHost } from "@manuelselch/pi-sdk/plugins";
import assert from "node:assert/strict";
import { worktreesUI } from "../../index.js";

type Mode = "create" | "move";
type Status = "idle" | "running" | "blocked";
interface Target { branch: string; base?: string }
interface Call { method: "context" | "create" | "move" | "retry" | "freshSession"; input: Record<string, unknown> }

/** Real plugin/Mantine components with controlled host replies; no Chat imports. */
export class WorktreeUiDriver {
  private sessionId = "source";
  private status: Status = "idle";
  private currentBranch = "main";
  private branches = ["main", "release/test", "feat/a-long-current-feature"];
  private failure?: "branch-in-use" | "session-initialization";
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
        context: async (input: Record<string, unknown>) => { this.calls.push({ method: "context", input }); if (this.contextUnavailable) return { ok: false, error: { code: "workspace-unavailable", message: "Not a Git checkout." } }; return reply({ branches: this.branches, currentBranch: this.currentBranch, defaultBase: this.currentBranch }); },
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
      connected: true,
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
    const action = worktreesUI.contributions!.find(entry => entry.placement === "session.header-actions")!;
    // JSDOM cannot assess clipping/anchor visibility; real geometry belongs to browser E2E.
    return <MantineProvider theme={{ components: { Menu: Menu.extend({ defaultProps: { hideDetached: false } }), Popover: Popover.extend({ defaultProps: { hideDetached: false } }) } }}>
      <worktreesUI.Provider host={this.hostValue!}>
        {createElement(context.Component)}
        {createElement(action.Component)}
        <textarea aria-label="Test composer" />
      </worktreesUI.Provider>
    </MantineProvider>;
  }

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

  private lifecycle(): Call[] { return this.calls.filter(call => call.method !== "context"); }

  async open(mode: Mode): Promise<void> {
    if (mode === "create") {
      await act(async () => { fireEvent.click(screen.getByRole("button", { name: "New worktree session" })); });
    } else {
      await this.openMenu();
      await this.chooseMenuAction("Move");
    }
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
    const label = document.querySelector("form")?.getAttribute("aria-label");
    await act(async () => {
      if (label === "New worktree") fireEvent.click(screen.getByRole("button", { name: "New worktree session" }));
      else if (label === "Move session to worktree") fireEvent.click(screen.getByRole("button", { name: "Worktree menu" }));
      else fireEvent.keyDown(document.body, { key: "Escape" });
    });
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

  async openMenu(): Promise<void> {
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Worktree menu" })); });
    await waitFor(() => {
      assert.equal(screen.getByRole("menu").style.opacity, "1");
      assert(screen.getByRole("menuitem", { name: "New session" }));
    });
  }

  async chooseMenuAction(action: "New session" | "New in main" | "Move"): Promise<void> {
    await act(async () => { fireEvent.click(screen.getByRole("menuitem", { name: action })); });
    if (action === "Move") await screen.findByRole("form", { name: "Move session to worktree" });
  }

  async shouldShowMenu(actions: readonly string[]): Promise<void> {
    assert.deepEqual(screen.getAllByRole("menuitem").map(item => item.textContent), actions);
  }

  async shouldHaveUnavailableMenuActions(actions: readonly string[]): Promise<void> {
    for (const action of actions) assert.equal(screen.getByRole("menuitem", { name: action }).getAttribute("data-disabled"), "true");
  }

  async shouldHaveNoOpenForm(): Promise<void> { assert.equal(screen.queryByRole("form") === null, true); }
  async shouldHaveNoOpenMenu(): Promise<void> { await waitFor(() => assert.equal(screen.queryByRole("menu") === null, true)); }
  async dismissMenu(): Promise<void> {
    await act(async () => { fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" }); });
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

  async switchCreationToMenu(): Promise<void> {
    vi.useFakeTimers();
    try {
      const button = screen.getByRole("button", { name: "Worktree menu" });
      await act(async () => { fireEvent.mouseDown(button); fireEvent.mouseUp(button); fireEvent.click(button); });
      await act(async () => { await vi.advanceTimersByTimeAsync(7000); });
    } finally { vi.useRealTimers(); }
  }

  async shouldKeepMenuFocus(): Promise<void> {
    const menu = await screen.findByRole("menu");
    assert.equal(menu.contains(document.activeElement), true, "Keyboard focus stays inside the menu");
    assert.equal(this.composerFocusAttempts, 0, "Opening the menu cancels pending composer restoration");
  }

  async dispose(): Promise<void> {
    cleanup();
    this.view = undefined;
  }
}
