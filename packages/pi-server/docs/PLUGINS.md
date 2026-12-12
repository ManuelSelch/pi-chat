# Host plugins and RPC

## Getting started

- Await `createPiServer({ plugins })` before listening. Plugins activate once per server, before HTTP and WebSocket construction; no feature plugins are enabled by default.
- Import the runtime from `@manuelselch/pi-server/plugins`; feature factories and contracts belong to separate plugin packages. Shared declaration/contract primitives come from `@manuelselch/pi-sdk/plugins`.
- Plugin activation alone does not expose a contract remotely. Add its contract to `pluginRpcContracts` to opt in.
- Server plugins are independent of agent sessions. The server ignores web entries; browser activation and UI slots belong to the embedding application. Pi extensions remain session-scoped.

## Lifecycle and local calls

- [`createPluginRuntime(plugins)`](../src/plugins/runtime.ts) creates an isolated registry. `start()` loads host entries sequentially in caller order; concurrent starts share one attempt. A failed or disposed runtime cannot restart.
- `setup(ctx)` receives `signal`, `provide(contract, implementation)` and `onCleanup(callback)`. Register cleanup before asynchronous work and honor the signal after each await.
- Providers must match a declared contract ID and revision, implement every declared method, and be unique. Undeclared methods are not exposed. Required contracts are checked after all setups, not used to sort dependencies.
- `runtime.client(contract)` creates typed async methods. Calls require completed startup and a matching provider; the provider's validators check inputs and outputs. Change the revision when shapes change: matching IDs and revisions does not compare schemas.
- Local calls preserve handler errors. Results completing after disposal are rejected, but side effects cannot be undone.
- `dispose()` withdraws providers, aborts activations, waits for pending loading and setup, then runs cleanups in reverse order. Repeated disposal shares one promise. Late registrations throw.
- Startup failure rolls back partial and earlier activations. All cleanups are attempted; `AggregateError` preserves combined failures. Cleanups must not register resources or await their own runtime's disposal.
- Cancellation is cooperative: unresponsive loading, setup, handlers or cleanup cannot be forcibly stopped. There are no deadlines, per-call cancellation, hot reload or sandboxing.
- Server close releases the extension binding, transport, HTTP listener, plugins and sessions in that order, attempting every step. Bootstrap failure also rolls back owned resources. Injected loggers remain caller-owned.
- [Runtime tests](../test/modules/server/plugins/runtime.test.ts) and [bootstrap tests](../test/modules/server/bootstrap/plugins.test.ts) cover lifecycle, validation, rollback and disposal races.

## Managed host activations

- [`createPluginManager(definitions, options?)`](../src/plugins/manager.ts), exported from `@manuelselch/pi-server/plugins`, supports bundled composition without discovery or filesystem access. The explicit `createPluginRuntime` API above retains its one-shot behavior for direct embeddings; bundled composition uses the manager.
- `start()` resolves even when optional activations fail. `list()` and revisioned `snapshot()` expose every definition's ID, name, description, desired `enabled`, actual status, generation and safe error. `subscribe(listener)` observes changes and returns an unsubscribe function; listener failures cannot break lifecycle work.
- Options accept local metadata (`id`, `name`, `description`, `defaultEnabled`), a desired-state map and asynchronous `persist(desired)`. Defaults are enabled without metadata. Unknown desired IDs survive persistence. Accepted preference changes persist before changing state or withdrawing providers; persistence failure leaves the snapshot and resources unchanged.
- `enable(id)`, `disable(id)` and `restart(id)` serialize lifecycle work. Enable retries failed setup; restart preflights a replacement declaration before teardown; the embedding loader decides whether this is fresh code. A failed preflight preserves the running activation. Required providers activate first; missing providers, revision mismatches, duplicate providers and dependency cycles fail before setup. Explicitly disabled dependencies are never automatically enabled; metadata-default-disabled dependencies can be enabled with their consumer.
- Active/starting dependents block disabling or restarting their provider. Each activation stages complete providers until setup succeeds, owns its abort signal and reverse cleanup stack, and increments its generation. Failure withdraws and cleans up only that activation; unrelated providers remain available.
- Disable withdraws and aborts immediately after preference acceptance, even while setup is pending; disposal withdraws and aborts synchronously. Cleanup waits for pending setup/loading and all callbacks are attempted. Cleanup failure poisons that plugin: no reactivation is allowed until process restart. Disposal releases consumers before providers and preserves cleanup failures.
- `client(contract)` routes through the current activation and validates both arguments and results. Calls while unavailable and results from withdrawn generations reject. Embedding attachment callbacks must use this live client instead of capturing startup implementations; this manager does not change Server transport or attachment wiring.
- `options.load(id, fresh?)` resolves declarations per activation and keeps disabled code unloaded; loader failures belong to that plugin. `blockedBy` names active dependents, and dependency failures raise `PluginDependencyError`, which the transport maps to an actionable message instead of a generic failure.
- Cancellation remains cooperative, with no deadlines or side-effect rollback. Setup/cleanup must not await lifecycle operations queued behind themselves. Snapshots intentionally contain generic safe failure descriptions; rejected explicit operations preserve their errors locally. Filesystem discovery, preference storage and network exposure live outside this module.
- [Manager tests](../test/modules/server/plugins/manager.test.ts) and [race tests](../test/modules/server/plugins/manager-races.test.ts) cover recovery, staging, dependency blockers, preference failures, generation rejection and shutdown races; [catalog tests](../test/modules/server/plugins/catalog.test.ts) cover lazy loading, isolated failures and stale-resolver rejection.

## Catalog composition and management transport

- [`createCatalogRuntime(catalog, services, preferencesFile?, discover?)`](../src/plugins/catalog.ts) turns metadata plus `load()` entries into a manager, exposes `plugin.list`/`plugin.enable`/`plugin.disable`/`plugin.restart` through `PluginManagement`, collects exposed contracts from activated declarations and dispatches attachment resolution through the live activation.
- [`PluginPreferenceStore`](../src/plugins/preferences.ts) reads and atomically merges the dedicated desired-state JSON file; corrupt data is reported without being overwritten. Disabling a plugin withdraws its RPC exposure and resolver.
- `createPiServer({ pluginCatalog, pluginPreferencesFile })` wires that runtime before HTTP/WebSocket construction. [`WebSocketTransport`](../src/transport/websocket-transport.ts) advertises the `pluginManagement` capability, returns snapshots from initialization and lifecycle operations, and publishes `server.plugins`; [`plugin-management.ts`](../src/transport/plugin-management.ts) sanitizes loader failures while preserving dependency blockers. `pluginRpcContracts` is derived from the catalog rather than the caller.
- When the embedding supplies `discoverPlugins`, Server advertises `plugin.rescan`. Discovery is additive and registers new IDs disabled without invoking their loaders. Repeated scans are idempotent and do not replace or stop existing entries. Discovery errors use safe text; clients cannot submit source paths.
- Chat supplies the generated host catalog, trusted local discovery, and a preferences path; Server never imports feature packages. [Management scenarios](../test/integration/plugin-management.test.ts) cover two clients, reconnect snapshots and persistence.

## WebSocket RPC

- `plugin.call` uses the existing initialized `/ws` connection and negotiated capability. Its server-scoped parameters are `contractId`, `contractVersion`, `method` and JSON `input`; successful responses contain `{ value }`.
- The [dispatcher](../src/transport/plugin-rpc.ts) checks the allowlisted ID, exact revision and method, then uses the local runtime client. Provider validation remains authoritative, non-JSON output is rejected, and handler/validator errors become sanitized `operationFailed` responses.
- SDK clients use `client.plugin(contract)` to call contract methods. Existing connection limits and request timeouts apply. Disconnect, stop, disposal or timeout leaves pending outcomes unknown; there is no replay, rollback or remote cancellation.
- [Socket scenarios](../test/integration/plugin-rpc.test.ts) cover shared and independent server state, reconnect, shutdown, initialization and restricted dispatch. [Dispatcher tests](../test/modules/server/transport/plugin-rpc.test.ts) cover validation, sanitization and JSON boundaries.
- No browser rendering, subscriptions, contract discovery or per-user authorization is added. Existing private-endpoint authentication and origin policy are unchanged.

## Attachments and message images

- `ServerPluginServices.onSessionEnded(listener)` subscribes during plugin setup and returns an unsubscribe function. It reports public runtime incarnation IDs after actual close, replacement or rekey—not browser navigation/disconnection. Server maps internal IDs before delivery; feature providers own their resource cleanup and register it with plugin teardown as well. The optional [Terminal plugin](../../../plugins/terminal/README.md) uses it to release session PTYs without adding feature-specific Server state.
- `ServerPluginServices.sessionKey(publicSessionId)` supplies the stable Pi session identity for staging scopes; `readMessageImage(publicSessionId, messageId, index)` reads bytes only from the named runtime’s projected user message. Closed/replaced/unknown public IDs fail normally.
- Generic host services also cover session context and transitions for plugins that orchestrate sessions: `getSession(publicSessionId)` returns `{ projectPath, sessionPath?, saved, status }` (`saved` is true only when the file exists), `createSession(projectPath)` opens a fresh runtime and publishes its inventory, `relocateSession(publicSessionId, projectPath)` continues a conversation in another checkout after rechecking idle state, and `archiveSession(sessionPath, archived)` updates the archive overlay. Feature packages own Git and their contracts; Server owns publication, idle admission and session identity.
- `getSessions(projectPaths)` returns canonical-path session records for the given checkouts. `withSessionScope(projectPaths, operation)` reserves those canonical paths for one guarded operation: it refuses busy or mutating sessions, blocks prompts, feature commands, create/open/relocate/reload/close into the reserved checkouts (including late-opening runtimes), and hands the operation a scope whose `archiveAndClose(sessionIds, action)` prepares saved-history archive metadata before `action`, rolls that metadata back when `action` fails, and closes runtimes only after `action` succeeds. Unwritten runtimes close without a metadata write; a persistence failure prevents the action and leaves sessions usable. Other checkouts stay unaffected.
- `resolveAttachments(publicSessionId, references)` is an optional embedding callback, separate from host activation/RPC exposure. Server invokes it before accepting an attachment submission; no configured resolver means rejection. Native prompts receive image content, never browser paths.
- SDK message submissions carry bounded opaque `{ provider, id }` references; snapshots/events carry `{ index, mimeType }` metadata only. Pi persists normalized image bytes and supports native image steering. Image-only messages are valid; shell/slash combinations and text-only models are rejected.
- The separate [attachments plugin](../../../plugins/attachments/README.md) owns staging/storage and UI policy; Server does not import it. No generic HTTP route-registration API or upload endpoint was added.

## Folder browsing

- Import `folderOpeningPlugin` and `folderOpeningContract` from `@manuelselch/pi-plugin-folder-opening`. Opt in with `plugins: [folderOpeningPlugin]` and allowlist that contract. Server loads only the host entry; browser peers are not required.
- `/host` exports `createFolderOpeningHost(directories)` for injected browsing services. It returns a host entry; override the canonical declaration's host loader for custom dependencies rather than defining a second identity.
- The plugin owns filesystem browsing without creating a session. Server owns independent core project-path validation; it does not import the browser service. The original `directory.browse` wire operation is removed. Classified safe failures are preserved; unexpected exceptions are sanitized. Optional listing fields are omitted instead of returned as non-JSON `undefined`.
- [Folder scenarios](../test/integration/folder-opening-plugin.test.ts) cover real SDK/WebSocket calls, navigation, safe failures and explicit exposure. Session creation remains separate.

## File opening

- Import `createFileOpeningPlugin` from `@manuelselch/pi-plugin-file-opening/host` and `fileOpeningContract` from `@manuelselch/pi-plugin-file-opening`. Opt in with `plugins: services => [createFileOpeningPlugin(services)]` and allowlist the contract. Server actions are usable after readiness, not during setup.
- The provider accepts `{ sessionId, path }`. The session ID is the public runtime incarnation ID; raw adapter IDs, closed or replaced IDs, and unknown sessions cannot select a runtime.
- The plugin owns `FileService`, filesystem validation and OS opening; Server supplies only `getSession(publicSessionId)` (`projectPath` among the generic context fields) after readiness. The plugin constructs its service (or accepts an injected service as the factory’s second argument) and classifies lookup failures as `sessionUnavailable`.
- Results are `{ ok: true }` or `{ ok: false, error }`. Existing canonicalization, readable-regular-file validation, bounded macOS opening and no-retry semantics apply. Files open on the server, not the browser; this does not reveal in Finder or browse folders.
- [File scenarios](../test/integration/file-opening-plugin.test.ts) cover named sessions, failures and explicit exposure with real temporary files and a fake OS opener. The original `file.open` wire operation and SDK convenience method are removed; there is no fallback. Omitting the plugin removes the capability.
