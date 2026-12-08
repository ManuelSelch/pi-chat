type Mode = "create" | "move";
type Status = "idle" | "running" | "blocked";
interface Target { branch: string; base?: string }

/**
 * Missing operations for the new package boundary; no existing Worktrees UI driver exists.
 * After approval, render the actual plugin provider/form inside Mantine, using the
 * public PluginUIHost contract and controlled plugin replies. Never mount Chat App
 * or import private application drivers/stores. DOM checks do not prove browser
 * focus, responsive geometry, persisted history, real Git, or Pi tool rebinding.
 */
export class WorktreeUiDriver {
  async givenSession(session: { id: string; status: Status; branch: string }): Promise<void> { throw new Error("Scaffolded: supply captured public host context and branch contract data to the real plugin provider"); }
  async open(mode: Mode): Promise<void> { throw new Error("Scaffolded: activate the plugin's contributed creation or Move control"); }
  async setTarget(target: Target): Promise<void> { throw new Error("Scaffolded: edit the real form's branch/base controls"); }
  async submit(): Promise<void> { throw new Error("Scaffolded: submit the real form and settle its controlled reply"); }
  async shouldRequestCreate(target: Required<Target>): Promise<void> { throw new Error("Scaffolded: assert exactly one fresh-session operation with the selected branch/base and no fork request"); }
  async shouldOfferBase(base: string): Promise<void> { throw new Error("Scaffolded: assert the full selected base value, not browser geometry"); }
  async shouldHaveMinimalForm(mode: Mode): Promise<void> { throw new Error("Scaffolded: assert only branch/base/submit, no first message/path/Cancel/helper copy, with Move icon submit accessibly named"); }
  async shouldRequestMove(target: Required<Target> & { sessionId: string }): Promise<void> { throw new Error("Scaffolded: assert exactly one Move request for the captured session and selected target"); }
  async setSessionStatus(status: Status): Promise<void> { throw new Error("Scaffolded: rerender public host session status without replacing its identity"); }
  async shouldBlockSubmission(): Promise<void> { throw new Error("Scaffolded: assert busy explanation and disabled submit without aborting the current turn"); }
  async shouldHaveNoRequests(): Promise<void> { throw new Error("Scaffolded: assert zero plugin lifecycle requests"); }
  async failNextRequest(reason: "branch-in-use" | "session-initialization"): Promise<void> { throw new Error("Scaffolded: provide one classified plugin rejection through the public host request port"); }
  async shouldShowFailure(reason: "branch-in-use" | "session-initialization"): Promise<void> { throw new Error("Scaffolded: assert actionable inline failure and no success output"); }
  async shouldRetainTarget(target: Required<Target>): Promise<void> { throw new Error("Scaffolded: assert branch/base inputs still contain the original selection"); }
  async shouldNotNavigate(): Promise<void> { throw new Error("Scaffolded: assert no generic navigation/draft handover callback was invoked"); }
  async retry(): Promise<void> { throw new Error("Scaffolded: activate the actual retry control"); }
  async shouldRequestEntryRetryOnly(): Promise<void> { throw new Error("Scaffolded: assert retry uses retained target/recovery context and sends no second checkout-creation request"); }
  async close(): Promise<void> { throw new Error("Scaffolded: dismiss the actual popover through its close control"); }
  async shouldBeClosed(): Promise<void> { throw new Error("Scaffolded: assert the form is absent"); }
  async dispose(): Promise<void> { throw new Error("Scaffolded: unmount the owning render and reset controlled host responses"); }
}
