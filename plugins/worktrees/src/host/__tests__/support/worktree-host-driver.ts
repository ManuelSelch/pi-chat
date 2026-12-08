export interface ConversationMessage { readonly role: "user" | "assistant"; readonly text: string }
export interface ConversationFixture { saved: boolean; title?: string; messages: readonly ConversationMessage[] }
export interface WorktreeTarget { branch: string; base?: string }

/**
 * Test-only host boundary. After approval: real isolated Git and Pi history files;
 * invoke the actual plugin contract through the managed host runtime. Use narrow
 * generic session-service ports for activation/archive and controlled failures.
 * Record ordering and real persisted history; never simulate Git success.
 * Actual Pi tool rebinding and browser draft/focus remain shell E2E assertions.
 * All methods are explicit scaffolds; no second application/runtime harness.
 */
export class WorktreeHostDriver {
  async givenRepository(): Promise<void> { throw new Error("Scaffolded: prepare an isolated real Git repository and snapshot its primary checkout"); }
  async givenConversation(fixture: ConversationFixture): Promise<void> { throw new Error("Scaffolded: prepare real saved/unwritten Pi history through existing public Pi/test-harness facilities"); }
  async prepareBaseBranch(branch: string): Promise<void> { throw new Error("Scaffolded: record a distinct base commit and restore the primary branch"); }
  async prepareUncommittedFile(path: string, content: string): Promise<void> { throw new Error("Scaffolded: create source-only content and record expected primary dirty state"); }
  async requestCreate(target: WorktreeTarget): Promise<void> { throw new Error("Scaffolded: invoke the plugin create contract and capture its authoritative result"); }
  async requestMove(target: WorktreeTarget): Promise<void> { throw new Error("Scaffolded: invoke the plugin Move contract and capture success or a classified rejection"); }
  async shouldHaveWorktree(branch: string, expected: { base: string; absentFiles?: readonly string[] }): Promise<void> { throw new Error("Scaffolded: inspect actual Git registration, exact base commit and filesystem contents"); }
  async shouldHaveActiveConversation(expected: { title?: string; messages: readonly ConversationMessage[] }): Promise<void> { throw new Error("Scaffolded: assert exact active Pi history, title and no duplicated messages"); }
  async shouldHaveActiveConversationCount(count: number): Promise<void> { throw new Error("Scaffolded: assert active generic session identities without counting archived source copies"); }
  async shouldArchiveOriginalHistoryAfterActivation(): Promise<void> { throw new Error("Scaffolded: assert original history file remains recoverable and archive is requested only after confirmed target activation"); }
  async shouldNotArchiveOriginalHistory(): Promise<void> { throw new Error("Scaffolded: assert no source archive operation was requested"); }
  async shouldKeepPrimaryCheckout(): Promise<void> { throw new Error("Scaffolded: compare primary HEAD, branch, contents and dirty state with the recorded baseline"); }
  async givenWorkingSession(): Promise<void> { throw new Error("Scaffolded: hold the captured generic session in a running state"); }
  async shouldFail(reason: "session-busy" | "branch-in-use" | "session-initialization" | "plugin-unavailable"): Promise<void> { throw new Error("Scaffolded: assert the classified contract rejection, not a notification or admission receipt"); }
  async shouldKeepCurrentTurnRunning(): Promise<void> { throw new Error("Scaffolded: assert no abort/dispose or session replacement was requested"); }
  async shouldKeepOriginalActiveAndUnarchived(): Promise<void> { throw new Error("Scaffolded: assert original identity/history remain active without archival"); }
  async shouldHaveLinkedWorktreeCount(count: number): Promise<void> { throw new Error("Scaffolded: count actual Git-linked checkouts, excluding the primary"); }
  async finishCurrentTurn(): Promise<void> { throw new Error("Scaffolded: release the same running session without replacing its identity"); }
  async failNextTargetInitialization(): Promise<void> { throw new Error("Scaffolded: inject one session-service failure after Git creation but before activation"); }
  async retryMove(): Promise<void> { throw new Error("Scaffolded: retry target entry, assert creation is not replayed and no sibling checkout is made"); }
  async disablePlugin(): Promise<void> { throw new Error("Scaffolded: disable the actual managed plugin provider"); }
  async shouldKeepActiveRuntimeUsable(): Promise<void> { throw new Error("Scaffolded: verify the generic session port remains available and was not stopped"); }
  async dispose(): Promise<void> { throw new Error("Scaffolded: release owned fixtures and remove only test-owned files"); }
}
