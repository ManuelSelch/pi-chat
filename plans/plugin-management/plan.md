# Plugin discovery and management

- Status: implemented; explicit feature acceptance still pending. Settings mockup revision 2 approved and preserved.

Merged into `main`; the merge kept the file-viewer `useFileLink` design for transcript links (no OS-opening fallback), so the file-opening package stays host-only and is listed in Settings through host-only catalog metadata.

Implementation evidence (all seven pipeline suites passed after the final commit): discovery/catalog generation from `piPlugin` metadata, managed host activations with per-plugin enable/disable/restart, dedicated server preference store with snapshot protocol and `server.plugins` events, endpoint-scoped browser manager with suspended roots, and the core Settings Plugins section. Browser enablement is local; host enablement is server-instance scoped, as planned. Fresh-code reload remains deferred to a separate plan.
- Goal: add a plugin package without editing core registration lists; enable, disable and restart bundled plugins safely from Settings.
- Existing boundaries: [plugin composition](../../docs/plugins.md), [host lifecycle](../../packages/pi-server/docs/PLUGINS.md), [SDK contracts](../../packages/pi-sdk-typescript/docs/PLUGINS.md).

## Scope and defaults

- Discover trusted repository workspaces only; never execute plugins from an opened project.
- Include plugins at build time; activate/deactivate them at runtime without restarting sessions or the server.
- Preserve currently enabled built-ins on initial rollout. New plugins declare an explicit default-enabled policy in their metadata.
- Restart means a new activation of the bundled code, not importing a newer package version.
- Defer external installation, npm updates, arbitrary local paths, production fresh-code reload, sandboxing and worker/process isolation.
- Change internal/public plugin contracts directly as needed; do not introduce legacy shims without asking.

## Ownership and contracts

- Repository tooling discovers packages and generates catalogs; SDK owns environment-neutral declarations and management wire types.
- Server owns host activations, contract routing and server-wide desired enabled state. Chat backend supplies generic host services and the persistence location.
- Chat owns browser activation, local browser-only preferences and contribution rendering. Settings only reads snapshots and requests changes.
- Catalog metadata includes plugin ID, display name, description, default-enabled policy and explicit host/web export specifiers. Use one validated `piPlugin` field in each package manifest.
- Runtime declarations retain executable contract validators and provided/required contracts. A standard host entry receives generic services and returns its declaration; package-local adapters replace feature-specific factories in Chat.
- Explicit RPC exposure is declared by each trusted host entry and checked against its provided contracts. Discovery alone must not expose every provided contract.
- Snapshot records include desired enabled state, actual status (`disabled`, `starting`, `active`, `stopping`, `failed`), safe error details and activation generation. Metadata remains visible while disabled.
- Serialize lifecycle mutations initially; make repeated enable/disable requests idempotent. Persist desired state, not transient runtime status.

## Phase 1: Discover bundled packages

- Extend [workspace tooling](../../scripts/plugin-workspaces.mjs) to read/validate plugin metadata without importing plugin code. Keep build-order discovery distinct from runtime dependency resolution.
- Generate deterministic host and browser catalogs with metadata and literal lazy imports. A missing environment entry is valid; host code must never enter browser output.
- Run generation before dev, build, typecheck and relevant tests. Watch manifest additions/removals/changes in development and refresh catalogs; rebuilding/restarting the development host is acceptable for catalog changes.
- Keep generated output disposable and excluded from Git; regenerate on a clean checkout and remove stale entries atomically.
- Derive embedding-app plugin dependencies/build inputs from discovered packages rather than introducing another hand-maintained core list. Verify npm workspace resolution and packed production artifacts.
- Migrate all seven current plugin packages, including host-only file opening and browser-only Chimes/Browser. Replace host and web registration arrays with catalog consumption.
- Replace feature-specific shell bindings with generic capability seams: file-opening actions, attachment resolution and injected host services must still work without package-specific imports in base application code.
- Preserve existing initial startup behavior in this phase; isolate lifecycle changes in the next phase.
- Acceptance: adding a fixture plugin requires no core source/dependency-list edit; both catalogs and production assets include the correct entries. Missing exports, duplicate IDs and invalid metadata fail clearly; removal leaves no stale import.

## Phase 2: Manage host activations

- Refactor [runtime](../../packages/pi-server/src/plugins/runtime.ts) into a manager with one activation record per plugin and a shared contract router.
- Provide list/snapshot, enable, disable, restart, subscription and whole-manager disposal operations. Keep direct embedding configuration available without filesystem discovery in Server.
- Each activation owns an abort controller, cleanup stack and generation. Stage providers until setup/validation succeeds, then publish together.
- On failure withdraw only that activation's providers and attempt all its cleanups. Unrelated active plugins remain available; optional plugin failure must not make management/recovery inaccessible.
- Reject calls while unavailable and results from old generations. Cancellation is cooperative; no claim that abort reverses side effects or terminates hung code.
- Validate required contract providers/revisions, missing dependencies and cycles before activation. Activate dependencies first and block disabling/restarting a provider with active dependents in the first version.
- Treat imported libraries as package dependencies, not runtime activation dependencies. Do not silently override an explicitly disabled required provider.
- Withdraw providers immediately on stop, await pending setup before cleanup, and preserve cleanup errors. A failed cleanup blocks reactivation until resolved/restarted at process level; do not layer new resources over unknown old ones.
- Route attachment resolution through the current activation instead of the captured startup resolver; disabled/restarted attachments must never use a stale resolver.
- Acceptance: enable → call → disable → rejected call → re-enable succeeds without restarting Server. Cover concurrent operations, failed setup, cleanup failure, shutdown races, dependencies and stale in-flight results.

## Phase 3: Persist and synchronize state

- Add a dedicated server plugin preference store, separate from Pi session settings; inject its location from Chat backend and use atomic writes with validated reads.
- Scope host plugin enablement to the server instance's configuration; changes affect every connected client. Browser-only preferences remain local and endpoint-scoped.
- Add core management operations/events to the existing SDK/WebSocket protocol, not to an optional plugin's RPC. Validate commands, sanitize errors and expose no filesystem entry paths.
- Return revisioned snapshots on connection/reconnect and publish status changes; SDK owns reconciliation. Do not replay lifecycle mutations after uncertain disconnects/timeouts.
- Persist an accepted desired-state change before reconciliation; write failure leaves desired/runtime state unchanged. Activation failure retains desired-enabled plus failed status for diagnosis and explicit retry.
- Preserve unknown stored IDs without executing them, allowing removed/reintroduced packages to retain preference. Report corrupt preference data without silently overwriting it.
- Do not claim per-user authorization: retain existing trusted-endpoint boundary and make server-wide consequences visible. External/untrusted deployment needs a separate authorization design.
- Acceptance: restart restores desired state; two clients converge; reconnect repairs missed events; persistence failures and interrupted operations never show false success.

## Phase 4: Isolate browser lifetimes

- Replace top-level eager loading with catalog metadata plus managed lazy activation. Disabled entries are listed without executing their loaders.
- Prototype sibling plugin roots and context-bound contribution bridges; prove viability before migrating every plugin. Preserve ordinary plugin-local React context/hooks without nesting mutable providers around the application.
- Manage commands, overlays, composer contributions, image renderers, settings contributions and side panels through stable shell-owned outlets. Order contributions deterministically.
- Unmount/restart only the target plugin; preserve shell state, unrelated plugin state, composer drafts, focus and selected session. Add error boundaries so a failed plugin cannot crash Settings or the shell.
- For host-dependent UI, require confirmed matching host availability. On host failure/disconnect remove actionable access and reconcile on reconnect; never automatically discard drafts on disconnect.
- Block local disable/restart while the target owns unsent work. Server-wide stops from another client must suspend contributions while retaining browser draft state until recovery or explicit user discard; do not promise a distributed atomic toggle.
- Close/fallback from a removed active panel, restore overlay focus and stop plugin-owned audio/listeners through cleanup.
- Acceptance: disabling/restarting any provider position cannot remount the shell or another plugin; hooks remain valid under StrictMode; failed loading can be retried and no duplicate commands/listeners survive restart.

## Phase 5: Settings and restart controls

- Before production UI work, create an isolated mockup, share its live preview, iterate and obtain explicit approval per the mockup-first guide.
- Include changed journeys in the approval handover: whole-plugin disable versus feature preference, server-wide versus browser-local scope, dependent blockers, drafts, errors and restart limitations.
- Add a core-owned Plugins section listing all catalog entries, toggles, scope, status, safe failure details and restart/retry actions. Keep it accessible with every optional plugin disabled.
- Retain plugin-specific feature settings separately; disabling a plugin hides its contributions, not its core management row or saved preferences.
- Prevent contradictory pending actions, explain blocked operations and show desired-versus-actual mismatch honestly.
- Acceptance: keyboard-accessible controls enable/disable/restart plugins; disabled plugins remain discoverable; existing chat and plugin journeys remain intact when enabled.

## Verification and delivery

- Implement each phase through small red → green → refactor steps; update current-system docs alongside each completed slice rather than presenting this plan as current architecture.
- Keep persistent acceptance scenarios in existing tooling, SDK, Server integration and Chat UI/e2e locations, with driver-owned mechanics. Do not weaken existing feature assertions merely to remove static registration assumptions.
- Add coverage for all-disabled startup, package discovery in clean production builds, RPC exposure restrictions, multi-client lifecycle, drafts, independent remounts and attachment/file-opening seams.
- Use Pi pipeline suites for final production verification: `lint`, `tooling`, `build`, `unit`, `packages`, `e2e`, `production-smoke`. Report failed or missing checks; focused tests are development feedback only.
- After visual implementation verification, start the actual application with managed preview and share the link. Browser automation/screenshots require the user's explicit opt-in.
- Commit only task-owned changes in verifiable slices; do not push automatically. Preserve this plan until explicit feature acceptance.

## Later: fresh-code reload

- Evaluate development HMR separately from production module replacement; Node ESM caching and shared browser React dependencies prevent treating a new import URL as reliable isolation.
- Decide whether workers/processes or versioned browser assets are justified before offering production fresh-code reload. Define rollback, resource ownership and contract compatibility in a separate plan.
