# Plugin boundaries

- SDK owns declarations and typed client transport; Server owns host activation and RPC dispatch.
- Feature packages own contracts, UI and host handlers. Chat supplies shell capabilities, not feature state.
- [Plugin development tooling](plugin-development.md) shares build/test defaults while preserving package-local dependencies, exports and behavioral tests.
- [Host integration](plugin-runtime.md), [SDK contracts](../packages/pi-sdk-typescript/docs/PLUGINS.md) and [Server lifecycle](../packages/pi-server/docs/PLUGINS.md) cover the non-UI boundaries.

## Bundled catalog and plugin management

- [Generated catalogs](../packages/pi-make/src/generated/) supply bundled plugins. Each `plugins/<name>` manifest declares `piPlugin` metadata and dedicated `catalog/host`/`catalog/web` export entries; [discovery](../scripts/plugin-catalog.mjs) validates them without importing plugin code and writes host/web catalogs atomically.
- [loadPluginUIs](../packages/pi-make/src/web/app/plugins/load-plugin-ui.ts) is the per-entry loader used by the manager; it validates each declaration before any of its UI is composed.
- [RegisteredPlugins](../packages/pi-make/src/web/app/plugins/RegisteredPlugins.tsx) reads the browser catalog, supplies `PluginUIHost` and passes server snapshots into [ManagedPlugins](../packages/pi-make/src/web/app/plugins/ManagedPlugins.tsx). Browser-only enablement is endpoint-scoped in local storage; host plugins follow the server snapshot.
- **Settings → Plugins** lists bundled plugins and newly discovered host-only plugins independently of their providers. **Rescan plugins** adds disabled rows from the configured sources; **Reload** applies an existing build without restarting sessions; **Rebuild & reload** builds first when the server reports support. See [local plugin setup](plugin-development.md#add-a-plugin-while-chat-is-running). Disabling a plugin hides its contributions, not its row or preferences.
- Disabled entries are not loaded; activation failures isolate to one plugin and stay retryable. Stopping a plugin that owns unsent work is blocked locally, and a stop from another client suspends contributions while retaining browser draft state.

## Browser contributions

- [Plugin](../packages/pi-sdk-typescript/src/plugins/plugin.ts) is the SDK declaration for host and UI entry loaders, which may return values or promises. Defining a plugin does not invoke its loaders. Its web loader returns UI contributions without a second ID, rather than imperative setup.
- [PluginUI](../packages/pi-sdk-typescript/src/plugins/plugin-ui.ts) declares a **Provider**, optional **commands**, placed UI **contributions**, **Overlay** and provider-bound **Workspace** content. `useWorkspace()` supplies the active workspace title/dismissal; the shell owns its single modal, Back navigation and focus return. Settings-only plugins omit commands and overlays. It has no identity of its own.
- [loadPluginUIs](../packages/pi-make/src/web/app/plugins/load-plugin-ui.ts) loads one catalog entry's declaration on activation and retains `{ id, ui }` plus its generation for composition. It skips host-only entries, preserves catalog order and rejects duplicate IDs. After loading, it validates command/contribution namespaces, uniqueness and supported placements; failures stay confined to that plugin instead of rejecting startup.

```mermaid
flowchart TD
    Chat["Generated web catalog + PluginUIHost"]
    Composition["PluginProvider<br/>ordinary React composition"]
    State["FolderOpeningProvider<br/>private opened state + host context"]
    Command["Open folder command"]
    Picker["FolderPickerContainer"]
    Menus["Existing action menus"]
    Outlet["PluginOverlayOutlet"]

    Chat --> Composition
    Composition -->|mounts| State
    State -->|shared context| Command
    State -->|shared context| Picker
    Menus -->|executes bound action| Command
    Command -->|opens| State
    Outlet -->|renders| Picker
    Picker -->|browse, create session, restore focus| Chat
```

- [RegisteredPlugins](../packages/pi-make/src/web/app/plugins/RegisteredPlugins.tsx) consumes the browser catalog and supplies `PluginUIHost`: read-only session ID/status summaries, explicit active-session ID (null outside a session), connection/project context, current-client requests, session creation/navigation (`focusSession`), returning composer focus (`focusComposer`), plus shared modal focus handling and `openQuickSwitcher(query)` navigation. The optional workspace-connection capability delegates validated endpoint changes and draft confirmation to Chat; [Saved Servers](../plugins/saved-servers/README.md) uses it from its Quick Open overlay. Commands may supply search keywords and structured repository/branch/detail context; `useRefreshCommands()` refreshes contextual availability on search opening.
- [PluginProvider](../packages/pi-make/src/web/app/plugins/PluginProvider.tsx) mounts keyed sibling activations beside the shell. Plugin hooks run beneath their own provider; layout-effect publication and `useSyncExternalStore` expose command, overlay and draft snapshots before paint.
- Static command definitions contain namespaced IDs, labels, placements and an action hook reading plugin-local context. Current action menus receive ordinary actions, including disabled state. The declaration still permits `projects`, but its legacy Projects UI consumer has been retired.
- The outlet mounts each plugin's Overlay component. Overlay-open hooks feed generic keyboard/focus guards; exiting dialogs retain DOM focus ownership until removal.
- Shell-owned DOM outlets receive context-bound portals from each activation: settings, overlays, side-panel content/icons/toolbars, widget actions, composer controls and message images retain plugin-local context. Removing any activation leaves shell and unrelated provider state mounted.
- `LoadedPluginUI.generation` keys activation restarts. `active: false` retains the provider and all-session draft checks while suppressing commands and contribution outlets. The manager must retain suspended roots and guard local removal using `usePluginDraftIds()` or `usePluginHasDraft(id)`; these hooks include drafts in inactive sessions.
- Render failures withdraw only that activation and invoke optional `onPluginError(id)`; recovery requires a new generation. Retained command handles become inert on suspension, failure or removal. This is React lifetime isolation, not a security sandbox.

## Composer contributions

- `PluginUI.useComposer(context)` is bound beneath its provider to an explicit session/draft key and enabled state. It returns declarative `actions` and `attachments` outlets, readiness/reference snapshots, a synchronous file-claim handler and a delivery callback. Hooks mount as ordinary components; there is no document-wide listener or imperative registration.
- `PluginUI.useDraftPresence(sessionId)` is checked for every `host.sessions` entry and the active session. `usePluginDraftPresence()` retains its active-view meaning; per-plugin draft guards include all sessions and suspended roots. Explicit lifecycle actions remain manager-owned.
- Chat owns textarea paste/drop events, command/keyboard behavior, submission and delivery confirmation. Plugins own acquisition, preview state and upload policy; they never add a second sender. The first claiming file handler wins; ordinary text paste/drop stays native.
- `PluginUI.MessageImages` optionally renders message image metadata; the host chooses the first registered renderer. Without one, transcript images retain a text placeholder. Image bytes are fetched only on demand, not included in snapshots.
- [Attachments](../plugins/attachments/README.md) implements both boundaries. Draft/host lifetime, limits and uncertainty are documented with that feature.

## Widget-link actions

- `PluginUI.widgetLinkActions` declares namespaced IDs, accessible labels, icons and action hooks. Hooks receive the explicit session ID, HTTP(S) link destination, application origin and `openPanel(id)`; returning null omits the action. Startup validates namespaces, uniqueness and required metadata.
- Chat renders compact icon-only actions beside existing OSC-8 widget links, without tooltips. Ordinary links retain external opening; literal URLs/Markdown are not linkified. No plugin means no extra controls.
- Widget content uses FancyAnsi's escaped HTML, projected into React text/style/link nodes so actions remain ordinary React siblings. Raw widget text never becomes HTML; styling, wrapping and disclosure remain unchanged.
- Previews can add a manual tab for an explicit widget link in the originating session. Managed previews open directly as tabs and do not generate widget links.

## Settings contributions

- `PluginUI.contributions` declares `{ id, placement, Component }`. IDs belong to the plugin namespace; placement names belong to the host. Settings uses `settings.feature-toggles` and `settings.agent-access`; side-panel tabs use the separate placement below.
- `loadPluginUIs` rejects duplicate/out-of-namespace contribution IDs and unsupported placements before mounting. `PluginUIOutlet` renders matching components in declaration order beneath the same plugin providers, with host-owned spacing.
- Settings places the generic outlets in Preferences and Agent access; the contributing plugin owns its labels, behavior and persistence. Omitting a plugin removes its controls. Context-bound outlets preserve provider state independently of Settings mounting.
- Providers own page-lifetime effects and preferences independently of contributed controls mounting/unmounting. Plugins may persist their own preferences; no generic settings database or server setting is introduced.

## Header contributions

- `placement: "session.header-context"` replaces the contextual header fragment for the active session; `placement: "session.header-actions"` requires an accessible `label` and appends controls to the existing header action group. Both accept an optional `available({ view })` predicate and are absent without an active session.
- The shell keeps the original branch/title fragment as fallback when no context contribution is available, keeps core archive/Later/close actions, and owns placement and focus; plugin providers own the controls' state and behavior.

## Side-panel contributions

- `PluginUI.contributions` with `placement: "side-panel"` requires a label and an `Icon` component as well as ID/content. An optional `available({ view })` predicate restricts availability to Home or transcript; absent predicates are always available. IDs remain plugin-namespaced; startup validates required metadata.
- The shell shows pinned contributions (Changes and Files) and opened plugin tabs in one scrolling strip. The fixed `+` menu opens or focuses other available contributions without duplicates. When only one contribution is available and it does not supply child tabs, the shell shows just its content and toolbar.
- Return `renderToolbar(actions)` for panel-local actions, optionally passing `"start"` to place navigation controls before the tabs. Provider-owned actions can use `Header({ RefreshAction })`.
- `useTabs()` publishes plugin-owned tabs, `+` menu entries and one-time reveal requests even while panel content is unmounted. `tabOnly` displays these tabs as peers of Files and Changes without a permanent root tab. Omit `close` for persistent tabs. Use `manualActivation` for tabs whose selection has side effects, and `indicator` for optional accessible status.
- Use the shared `RefreshAction` for refresh, rescan, and reload: report idle, loading, or error from the plugin’s own request state. Loading shows an in-place spinner and blocks duplicate clicks; failures show a retry icon. Keep detailed errors, contextual retries, filters, and item-level actions in the panel.
- [SidePanelProvider](../packages/pi-make/src/web/app/plugins/SidePanelProvider.tsx) owns opened plugin tabs, active contribution and closed/split/expanded layout per conversation (Home is separate). Hiding the pane keeps its tabs. Opening an available panel by ID retains expanded mode; header controls remain independent of tab navigation.
- Expansion resizes the existing outlet without remounting content or changing plugin contracts. Transcript/composer/widgets stay mounted but hidden and inert. Restore returns focus to expand; Escape restores unless an editor, popup, prompt or overlay owns it, and does not abort the agent while expanded.
- Inactive content unmounts by default. Visited pinned contributions with `keepMounted` stay hidden but mounted while switching tabs in an open panel, and unmount when it closes. Tab-only contributions may also retain live child tabs while the panel is closed. Only the active contribution gets the toolbar; provider-owned preferences remain independent of visibility.
- Chat reserves panel width for the transcript, fixed composer and widget gutters. Split mode uses 46% of the available workspace; below 760px available or when explicitly expanded it replaces chat and composer within the workspace below the app header, retaining navigation and the chat draft.
- If the selected tab-only contribution loses its last tab, the shell closes the sidebar rather than exposing the empty outlet. Other plugin tabs and their processes are not changed.
- [Shared panel tests](../packages/pi-make/src/web/app/plugins/__test__/side-panel.dom.test.tsx), [layout tests](../packages/pi-make/src/web/app/components/__test__/workspace-layout.test.ts) and [diff-review browser scenarios](../packages/pi-make/testing/e2e/diff-viewer.spec.ts) cover shell ownership and review preservation.
- The shell knows no Git methods or diff state. Omitting all panel contributions removes the toggle; adding another tab needs no feature-specific shell button.
- Browser consumers must scan contributed Tailwind classes; Chat explicitly scans both viewers’ and Browser's compiled web entries plus the shared code-review library in its stylesheet, after their builds.

## Transcript file links

- `PluginUI.useFileLink({ openPanel })` binds a plugin-owned async action beneath its Provider. The shell selects the first contributed file-link handler, supplies decoded path/session/optional line range and owns only panel opening.
- [PluginFileActionsProvider](../packages/pi-make/src/web/app/plugins/PluginFileActionsProvider.tsx) wires transcript actions beneath the side-panel provider. Missing handlers/panels or disconnects surface ephemeral feedback, never default-app fallback. HTTP(S)/mailto links retain browser behavior.
- Files resolves paths on the captured session's server using its existing read RPC; canonical project containment applies to absolute and relative paths and symlinks. No browser filesystem access or new host RPC is required. See [Files behavior and limits](../plugins/file-viewer/README.md).

## Features

- [Folder opening](../plugins/folder-opening/docs/architecture.md) registers `folder-opening.open`. [FolderOpeningProvider](../plugins/folder-opening/src/web/stores/FolderOpeningProvider.tsx) owns dialog state; the command and picker read the same private context.
- The plugin owns its container, browsing client and error handling. Chat has no picker import, feature overlay field or folder RPC methods.
- [File opening](../plugins/file-opening/README.md) owns its contract, host/filesystem implementation and browser request actions in a standalone workspace; transcript links are bound to the viewer plugin's `useFileLink` capability instead, and the shell composes no feature-specific opening logic.
- [Chimes](../plugins/chimes/README.md) contributes `chimes.enabled` at `settings.feature-toggles`; its provider owns browser-local preferences, transition tracking and audio cleanup independently of Settings visibility.
- [Previews and Project Widgets](../plugins/browser/README.md) both embed apps in the side panel. Existing ad hoc previews remain session-scoped. Managed App definitions are host-local and repository-scoped; each Git worktree owns its running instance. See [Project Widgets configuration](../plugins/browser/docs/project-widgets.md).
- [Diff viewer](../plugins/diff-viewer/README.md) contributes `diff-viewer.changes` at `side-panel` only in transcript view; its package owns Git reads, comparison selection, the virtualized Diffs renderer and inline review drafts/batch delivery. [Review lifecycle](../plugins/diff-viewer/docs/review.md) documents anchors, state ownership and delivery confirmation. [Browser scenario](../packages/pi-make/testing/e2e/diff-viewer.spec.ts) exercises real Git/RPC alongside chat.
- [Token usage](../plugins/token-usage/README.md) contributes **Usage** (`token-usage.usage`) and **Activity** (`token-usage.activity`) at `side-panel`; its host scans local Pi sessions and owns aggregation/charts. Usage totals are local estimates, never billing. [Activity](../plugins/token-usage/docs/activity.md) reports recorded tool/message counts and persisted model/tool durations with session/project scope and manual refresh.
- [Follow-up Review](../plugins/follow-up-review/README.md) is off by default. Its host prepares a local worktree batch, consumes one approval, and runs the existing Jev bridge before drafting explanations for the top five. Pi Make shows the cited excerpts and keeps reviewer marks in the panel; it does not edit sessions or launch fixes.
- [Kaneo](../plugins/kaneo/README.md) contributes a **Tasks** side-panel tab with board advancement and a status menu in task details. Its host owns server-only API credentials, reads/status updates and persistent repository mapping shared by worktrees; its browser provider owns grouped tasks, details/comments, mapping choices and stale-response isolation. Configuration and limits are in its [host guide](../plugins/kaneo/docs/host.md).
- [Worktrees](../plugins/worktrees/README.md) contributes a branch button at `session.header-context` opening filtered quickswitcher commands. Its commands own creation, Move, fresh sessions, Push and linked-checkout Merge/Remove; create/Move/Push use the shared workspace surface. The host owns real Git and scoped session orchestration; disabling it withdraws only its UI/RPC and restores the ordinary header. Merge/removal keep their confirmations and return Home after archiving affected sessions. “New in main” means the primary checkout, not a branch literally named `main`. Push only publishes the current branch; first push explicitly chooses a remote and sets upstream.
- [Attachments](../plugins/attachments/README.md) owns screenshot uploads, previews and staged-file cleanup; core SDK/Server owns structured message delivery and Pi history reads.
- [File viewer](../plugins/file-viewer/README.md) contributes `file-viewer.files` beside Changes, with lazy project-tree browsing, read-only full-file rendering and session/project-scoped comments. It shares controls, theme/workers and delivery confirmation through the ordinary [code-review library](../packages/code-review/README.md), not through a dependency on diff-viewer. Transcript file links use its `useFileLink` hook and server reads to select files and navigate `#L42`/`#L42-L46` targets, preserving review drafts. Missing/unsupported/outside-project targets show inline errors with no OS fallback.
- [Terminal](../plugins/terminal/README.md) contributes `terminal.panel` only in transcript view; initially disabled. Its host owns real PTYs, session-generation guards, bounded non-destructive output and descendant cleanup through existing plugin RPC. The browser retains emulators across panel unmounts and scopes input/geometry to the active attachment. Actual runtime closure/replacement is signaled through the generic host-service notification; navigation and socket loss do not end shells. Terminal-focused DOM marks generic keyboard ownership so core Escape handling does not abort Pi. See [browser scenarios](../packages/pi-make/testing/e2e/terminal.spec.ts) and [host scenarios](../packages/pi-server/test/integration/terminal-plugin.test.ts).
- [Previews](../plugins/browser/README.md) contributes named tabs beside Changes and Files. The plugin host owns agent-started processes per session; the web provider owns iframe visibility, manual URLs and each client's open tabs. No script injection or annotation routing.
- Host enablement is server-owned and shared by every connected client; browser-only enablement stays local to the endpoint. Catalog entries declare which contracts they expose, and a disabled host plugin withdraws its RPC exposure.
- Native Pi prompts, widgets and footer status remain separate from browser plugin contributions.
