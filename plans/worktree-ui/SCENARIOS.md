# Scenario ownership and boundary changes

- Revision: 4 (package, core and thin E2E implemented). Outcomes retained; verification boundaries redistributed explicitly, not silently deleted.
- All three boundaries are green: 7 host, 6 UI and the eight thin browser E2E journeys.

## Approval handover: slice, scenarios, boundaries

- **Slice:** first optional `plugins/worktrees` slice only (header-plus creation and Move). Merge/removal stay out.
- **Scenarios:** see the boundary table below; package host/UI suites and thin browser E2E journeys are green.
- **Behavior changes:** no production behavior changes in this revision. Only test drafts, drivers, and this boundary map changed.
- **Open questions:** none; earlier source-history/setup decisions are settled and recorded in [SLICE.md](SLICE.md).
- **Approval requested:** approval of this scenario revision (package-first test placement and boundary redistribution) before implementation begins.

Boundaries used below:

- **Package host** — [host scenarios](../../plugins/worktrees/src/host/__tests__/lifecycle.scenarios.test.ts): real Git/history policy through the plugin host contract.
- **Package UI** — [UI scenarios](../../plugins/worktrees/src/web/__tests__/worktree-ui.scenarios.dom.test.ts): real plugin/Mantine form with controlled host replies.
- **Chat E2E** — thin [application composition](../../packages/pi-chat/testing/e2e/worktree-session-lifecycle.spec.ts) and [optionality](../../packages/pi-chat/testing/e2e/worktree-plugin.spec.ts) journeys.
- **Core (implementation)** — generic SDK/Server/Chat coverage required at implementation; not claimed here.

## Feature host: Worktrees package

- [Host scenarios](../../plugins/worktrees/src/host/__tests__/lifecycle.scenarios.test.ts) own chosen-base Git checkout, empty-session creation, saved/unwritten history, title, source-copy archival ordering, source-only edits, busy refusal/recovery, occupied branch, initialization failure/retry reuse, and disabled-provider effects.
- Real temporary Git and Pi history must be exercised after approval. Inject narrow generic session ports for activation/archive ordering and initialization faults; do not simulate Git or implement another session engine.
- Archive assertions verify recoverable original files plus the generic archive request after activation. Core archive persistence remains core-owned; the assembled browser Move asserts a single visible continuation.
- Host disabled-provider coverage uses the managed contract, not a component stub. Actual native commands remain a shell integration scenario.

## Feature UI: Worktrees package

- [UI scenarios](../../plugins/worktrees/src/web/__tests__/worktree-ui.scenarios.dom.test.ts) own create/move request distinction, selected/default base, minimal form, busy submit, inline errors with retained inputs, retry without new creation, and cancellation without lifecycle/navigation calls.
- Render actual plugin/Mantine components with controlled public host replies. No private Chat imports, Playwright, filesystem, or Git in the UI driver.
- DOM selected-value checks do not prove full-name visibility, responsive geometry, or real focus; those remain browser-review responsibilities and relevant E2E checks.

## Application composition: thin Pi Chat E2E

- [Header workflows](../../packages/pi-chat/testing/e2e/worktree-session-lifecycle.spec.ts): create then select; saved Move at desktop/phone widths; unwritten Move draft handover; cancellation focus.
- Saved and unwritten Move both remain because saved-path and runtime-keyed drafts have different core ownership paths. Assert focus before any navigation helper can repair it.
- Keep one real-tool context/isolation probe in saved Move: only assembled plugin → Server → Pi execution proves runtime rebinding. It is not replaced by a host service spy or projected cwd.
- [Optionality workflows](../../packages/pi-chat/testing/e2e/worktree-plugin.spec.ts): disable/re-enable without losing chat; disable in an existing checkout while retaining labels/navigation/draft; native slash entry with the plugin disabled.
- Detailed base selection, dirty-file isolation, busy/failure/retry matrices, archival policy and mutation counts move out of E2E; they are owned by host/UI scenarios above.

## Outcome traceability: every original draft outcome and its verifier

| Original outcome | Verifying boundary | Scenario / evidence |
| --- | --- | --- |
| Create from chosen base; keep source draft | Package host + UI; Chat E2E composition | Host "creates an empty session from the chosen base"; UI "creation submits only branch and selected base"; E2E "header creation opens an empty conversation and preserves the source draft" |
| Move saved transcript/title/draft; archive source; leave source edits | Package host + UI; Chat E2E composition + real-tool probe | Host "moves saved history and title, archives the original only after activation"; UI "Move defaults to the current branch"; E2E "header Move keeps the conversation, draft, focus and real tool context" |
| Move empty session before any reply | Package host; Chat E2E runtime-keyed draft | Host "moves an unwritten empty session"; E2E "moving an unwritten session hands its runtime-keyed draft to the new conversation" |
| Busy refusal; active turn not aborted; later Move allowed | Package host + UI; Core atomic admission at implementation | Host "refuses a busy session without interrupting it"; UI "busy status blocks submission without a request" |
| Occupied branch leaves original active/unarchived | Package host + UI | Host "rejects an occupied branch"; UI "an occupied-branch error stays inline without losing the target" |
| Initialization fails; original/draft retained; retry reuses checkout | Package host + UI; Core draft handover via E2E saved Move | Host "keeps the original on initialization failure and reuses the created checkout"; UI "initialization failure retains inputs and retries entry" |
| Cancel keeps source/draft/focus and creates nothing | Package UI; Chat E2E focus/draft | UI "closing creation or Move never sends a lifecycle request"; E2E "closing Move restores composer focus and the original draft" |
| Disable removes only optional UI and can re-enable | Package UI + host contract; Chat E2E | UI definition/host contract lifecycle; E2E "disabling Worktrees removes only its controls and re-enabling restores one set" |
| Existing worktree remains usable with plugin disabled | Package host; Chat E2E | Host "disabling the host plugin withdraws its contract without stopping sessions or removing worktrees"; E2E "disabling Worktrees keeps an existing worktree conversation, draft and branch context usable" |
| Native slash commands still work | Chat E2E (existing native-command fixture) | E2E "native worktree commands still create and enter a checkout when the UI plugin is disabled" |

## Core coverage ownership

- Existing session/archive/transport and draft tests stay in their packages; no feature-specific assertions are moved into them.
- Implementation must extend generic core header validator/outlet tests with synthetic non-worktree contributions, fallback restoration, and stale-action withdrawal.
- Generic Server session-transition tests must enforce atomic busy admission and generic draft/navigation handover tests must cover identity/path changes. Host injected-port assertions do not prove those core implementations.
- These core additions are required verification work, not claimed passing coverage in this draft; no new generic API has been implemented yet.
