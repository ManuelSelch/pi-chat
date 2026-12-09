# Merge and remove — scenario review

- Status: implemented and verified on `feat/worktree-lifecycle-menu`. Scenarios approved by the user; this document stays until whole-feature acceptance.
- Visual baseline: approved [header-menu revision 8](../../mockups/worktree-lifecycle/DESIGN.md). User explicitly changed successful navigation to Home and requested archival; no new layout proposed.
- User decisions: Merge alone archives/closes the current session, leaves siblings/worktree intact, and shows Home. Remove, including post-merge removal, archives/closes every referencing session and shows Home. Never create a replacement session.

## Slice

- Enable Merge/Remove in the optional Worktrees plugin; preserve create, Move, fresh-session actions, plugin optionality and existing archive/Later flows.
- Keep branches and saved conversation content. Unwritten runtimes close without archiving a nonexistent history file.
- Merge into the primary checkout's actual checked-out branch, not the creation base. Normal Git merge, no squash/rebase/automatic source commits. Require clean source and target; abort conflicting merges.
- Require explicit discard consent for dirty removal. Never remove the primary checkout or silently force locked worktrees.
- Working/blocked sessions in affected checkouts block operations. Server must recheck admission, not trust UI status.
- Exclude branch deletion, pushing, PRs, external native-extension changes and sidebar redesign.

## Scenarios

- Both scenario files use `describe("merge")` and `describe("remove")`; Merge & remove belongs to Merge. Shared setup stays outside the groups. No behavioral assertions were removed.

### Host: real Git, managed plugin RPC, controlled session ports

- **[Merge into the actual primary branch](../../plugins/worktrees/src/host/__tests__/merge-remove.scenarios.test.ts#L10)**
  - Given a committed feature, primary `develop`, and an idle sibling; when merging without removal; then target contains the change, only current session archives/closes, sibling stays usable, checkout/branch/history remain, and no new session opens.
  - Behavior & verification: new Git/orchestration coverage; exact runtime/archive set and actual target contents, not browser rendering.
- **[Merge and remove](../../plugins/worktrees/src/host/__tests__/merge-remove.scenarios.test.ts#L24)**
  - Given a committed feature and sibling; when merging with removal; then primary contains changes, every referencing session archives/closes, checkout disappears, branch/history remain, and no replacement opens.
  - Behavior & verification: new integrated plugin policy with real Git and controlled session services.
- **[Remove unmerged work](../../plugins/worktrees/src/host/__tests__/merge-remove.scenarios.test.ts#L94)**
  - Given unmerged committed work and siblings; when removing; then sessions archive/close, checkout disappears, branch/commits/history remain and primary is unchanged.
  - Behavior & verification: new destructive-operation boundary; no implicit branch deletion.
- **[Close unwritten sessions](../../plugins/worktrees/src/host/__tests__/merge-remove.scenarios.test.ts#L106)**
  - Given an unwritten session; when removing; then its runtime closes without attempting a nonexistent history archive or creating a replacement.
  - Behavior & verification: new empty-session lifecycle coverage using existing saved/unwritten distinction.
- **[Dirty checkouts block merge](../../plugins/worktrees/src/host/__tests__/merge-remove.scenarios.test.ts#L36)**
  - Given dirty source or primary; when merging; then classified refusal leaves Git, sessions and history unchanged.
  - Behavior & verification: new parameterized safety coverage for both checkouts.
- **[Explicit discard consent](../../plugins/worktrees/src/host/__tests__/merge-remove.scenarios.test.ts#L117)**
  - Given dirty source; when removing without consent then with consent; then first attempt changes nothing, second removes and archives, leaving primary unchanged.
  - Behavior & verification: new refusal/recovery coverage; consent applies to source only.
- **[Busy sibling refusal and retry](../../plugins/worktrees/src/host/__tests__/merge-remove.scenarios.test.ts#L46)**
  - Given a working sibling; when merging/removing; then refuse without interruption; after it becomes idle, retry succeeds with the appropriate archival scope.
  - The corresponding [Remove example](../../plugins/worktrees/src/host/__tests__/merge-remove.scenarios.test.ts#L131) is in its own describe block.
  - Behavior & verification: separate session safety coverage for each operation. Core admission/race checks also need real application-service tests, since the host fixture cannot prove concurrency protection.
- **[Conflict abort](../../plugins/worktrees/src/host/__tests__/merge-remove.scenarios.test.ts#L59)**
  - Given conflicting changes; when merging with cleanup selected; then target/source/session/history baseline remains, no merge is in progress, and checkout is kept.
  - Behavior & verification: real Git conflict and abort, not an injected conflict string.
- **[Protect primary](../../plugins/worktrees/src/host/__tests__/merge-remove.scenarios.test.ts#L68)**
  - Given current session in primary; when merge/remove RPC is requested; then refuse without mutations.
  - See also [Remove primary protection](../../plugins/worktrees/src/host/__tests__/merge-remove.scenarios.test.ts#L144).
  - Behavior & verification: server protection independent of disabled menu items.
- **[Partial cleanup failure](../../plugins/worktrees/src/host/__tests__/merge-remove.scenarios.test.ts#L76)**
  - Given committed source and locked checkout; when merge succeeds but removal fails; then report merged-but-not-removed explicitly and retain sessions; after unlocking, standalone removal succeeds.
  - Behavior & verification: new partial-success recovery; never falsely claim the successful merge was rolled back.
- **[Removal failure](../../plugins/worktrees/src/host/__tests__/merge-remove.scenarios.test.ts#L152)**
  - Given locked checkout; when removing; then classified failure leaves checkout, sessions and archival state unchanged.
  - Behavior & verification: real Git failure, no hidden force/unlock.

- **[Remove an already-merged worktree with an existing saved session](../../plugins/worktrees/src/host/__tests__/merge-remove.scenarios.test.ts#L160)**
  - Given a clean already-merged worktree and an existing saved idle session; when standalone Remove is confirmed without discard consent; then remove the checkout, archive/close the session, preserve branch/history and primary checkout, and create no replacement session.
  - Behavior & verification: explicit happy-path removal coverage through real Git and controlled session ports. The fixture establishes merged state without invoking the Merge action under test.

### UI: real Mantine, controlled RPC replies

- **[Merge summary](../../plugins/worktrees/src/web/__tests__/merge-remove.scenarios.dom.test.ts#L11)**
  - Given source, actual primary branch, commit/file counts and two sessions; when confirming Merge; then show the correct route/summary/consequence, send one exact merge RPC and open no session.
  - Behavior & verification: new rendering/request coverage; does not prove real Git or Chat composition. Home follows from the closed session and is not asserted here.
- **[Optional cleanup](../../plugins/worktrees/src/web/__tests__/merge-remove.scenarios.dom.test.ts#L25)**
  - Given Merge confirmation; when selecting removal; then explain all-session archival and send `remove: true`.
  - Behavior & verification: new checkbox and consequence copy coverage.
- **[Dirty/unmerged removal warning](../../plugins/worktrees/src/web/__tests__/merge-remove.scenarios.dom.test.ts#L84)**
  - Given dirty unmerged source; when opening Remove; then warn and block until discard consent, then send the exact remove RPC and show Home.
  - Behavior & verification: new visible safety/consent coverage.
- **[Unsafe merge disabled](../../plugins/worktrees/src/web/__tests__/merge-remove.scenarios.dom.test.ts#L39)**
  - Given dirty source, dirty primary, or busy sibling; when opening Merge; then show the specific warning and prevent a lifecycle request.
  - Behavior & verification: new parameterized UI admission coverage; server remains authoritative.
- **[Inline conflict](../../plugins/worktrees/src/web/__tests__/merge-remove.scenarios.dom.test.ts#L51)**
  - Given a conflict reply; when confirming Merge; then show an inline error and do not navigate or request cleanup.
  - Behavior & verification: new error rendering/navigation coverage.
- **[Cancellation](../../plugins/worktrees/src/web/__tests__/merge-remove.scenarios.dom.test.ts#L62)**
  - Given either confirmation; when dismissing; then no lifecycle request or navigation occurs.
  - See also [Remove cancellation](../../plugins/worktrees/src/web/__tests__/merge-remove.scenarios.dom.test.ts#L100).
  - Behavior & verification: preserved non-destructive dismissal, with one example in each operation group.
- **[Primary actions disabled](../../plugins/worktrees/src/web/__tests__/merge-remove.scenarios.dom.test.ts#L73)**
  - Given primary checkout; when opening menu; then Merge/Remove remain disabled.
  - See also [Remove disabled in primary](../../plugins/worktrees/src/web/__tests__/merge-remove.scenarios.dom.test.ts#L111).
  - Behavior & verification: changes existing unconditional-disabled assertion to contextual availability, without deleting menu coverage.

- **[Remove an already-merged worktree](../../plugins/worktrees/src/web/__tests__/merge-remove.scenarios.dom.test.ts#L120)**
  - Given a clean already-merged worktree with one existing session; when opening and confirming Remove without discard consent; then explain the archival consequence, send one remove RPC with `discard: false`, and open no session.
  - Behavior & verification: plugin UI happy path complements host archival/removal coverage; no application composition test.

### Verification boundary

- User explicitly excluded application smoke/composition tests for this slice. All Worktrees-specific scenarios belong in the plugin package.
- Core tests cover generic lifecycle admission, archival/closure and persistence failures without Worktrees imports or assumptions. No synthetic-plugin composition smoke test is required.
- Home is reached because the archived active session is removed from the shell's inventory: the reducer turns a removed selected tab into a closed view. The plugin UI asserts only its own contribution (confirmation closes, no session is created or focused); the rendered Home screen is not asserted here and no browser-composition coverage is claimed.
- The user reviewed the explicit `PluginUIHost.showHome()` call and chose to drop it: it duplicated `closeView({ preserveDraft: true })` and the shell already navigates Home when the active session closes.

## Technical boundaries and missing mechanics

- Extend existing plugin host/UI drivers; explicit throwing scaffolds are currently **not run**, not behavioral red tests. No new Chat browser scenarios or driver additions for this slice.
- Plugin owns Git inventory, merge/remove, preflight data, typed RPC, confirmations and inline results. Core stays Git-agnostic.
- Extend generic Server session services for scoped session enumeration, guarded idle admission and batch archive/close. Protect affected source/target sessions against prompts and concurrent lifecycle changes while Git operates; prevent new/opened/moved runtimes from entering a reserved checkout mid-operation. Add focused real application-service tests for these guards and persistence failures during implementation.
- Do not close sessions merely to attempt Git removal. Validate/preflight first; prepare archival metadata safely before destructive removal, roll it back if Git fails, then close runtimes after success. A metadata persistence failure must stop removal and leave runtimes usable. Report partial failures honestly rather than presenting them as unchanged or complete.
- Home needs no new UI-host capability: the server closes the affected runtimes inside the archive transaction, the transport publishes the new inventory before the RPC response, and the shell closes the view of a removed selected tab. Successful archival must not select an unrelated open session; do not introduce a Worktrees conditional in Chat core.
- Refresh confirmation preflight on open and revalidate at submission. Reject changed target identity rather than silently merging into a different branch than confirmed.
- Update affected current docs with implementation; retain existing plans/mockup and all executable scenarios. Final verification uses configured Pi pipeline suites; production preview follows verification.

## Behavior changes

- New: enabled contextual Merge/Remove and safe lifecycle services.
- Changed from mockup: successful Merge archives current session and shows Home; removal archives all referencing sessions and shows Home rather than opening primary.
- Changed coverage: existing header tests expecting Merge/Remove always disabled must instead assert primary-disabled/linked-enabled behavior; preserve action order and create/Move/fresh-session coverage.
- Preserved: history content, branches, unrelated sessions, optional plugin behavior, existing archive/Later and native commands.
- Removed journeys: None. No existing creation/Move behavior is removed.

## Approval requested

- Approved by the user ("scenarios approved. implement"). Approval authorized this implementation slice, not final feature acceptance.

## Implementation and verification

- Implemented: plugin contract `inspect`/`merge`/`remove` plus `context.primary`; real Git inspect/merge/remove in `plugins/worktrees/src/host/git.ts`; host orchestration with primary protection, identity revalidation, dirty/busy/conflict/cleanup-failed classification in [host/index.ts](../../plugins/worktrees/src/host/index.ts); Mantine confirmation [LifecycleDialog](../../plugins/worktrees/src/web/components/LifecycleDialog.tsx) with contextual menu enablement; generic Server `getSessions`/`withSessionScope` in [session-scope.ts](../../packages/pi-server/src/application/session-scope.ts). No SDK or Chat navigation capability was added.
- Verification (Pi pipeline, current dirty revision): lint, tooling, build, unit (1,107 Chat tests), packages build/typecheck/tests/coverage/artifacts/protocol, browser E2E (144 tests) and production smoke all passed.
- Focused evidence: Worktrees package 53 tests across 7 files, including 15 host and 12 UI merge/remove scenarios; Server `session-scope` 9 tests covering reservation, busy/blocked refusal, late-opening races, archive-before-action ordering, rollback, persistence failure and unwritten runtimes; [scoped archive integration](../../packages/pi-server/test/integration/scoped-session-archive.test.ts) proves the published catalogue marks archived sessions so the sidebar drops them.
- Fixed after review: the scoped plugin path published only the open-session inventory, so the catalogue kept showing an archived session whose checkout had been removed. The transport now refreshes the catalogue after archival, matching the ordinary `session.archive` path. The integration test fails without that refresh and passes with it.
- Fixed after review: Pi writes its own untracked metadata (`.pi-chat/`, `.pi-sessions/`, `.pi/`, `auth.json`, `models-store.json`) into a checkout when its agent directory resolves there. That metadata is no longer treated as a user change, so it neither blocks merge nor forces discard consent, and a worktree carrying only that metadata can still be removed. Tracked edits and real uncommitted files still block, and the locked-worktree refusal is unchanged.
- Deviations: the approved mockup returned to the primary checkout; the user directed Home instead, so no replacement session opens, and Home now follows from the closed active session rather than an explicit plugin call. Existing coverage that asserted Merge/Remove always disabled now asserts linked-worktree enablement with a separate primary-disabled case; the browser driver gained a contextual lifecycle assertion and the plugin E2E keeps its focus flow. No other approved outcome or assertion was weakened.
- Remaining: no application composition/smoke test was added, per user instruction. Merge of an already-up-to-date branch is proven in the host suite, not through the browser.
