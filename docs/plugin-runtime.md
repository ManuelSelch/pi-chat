# Plugin host integration

## Direct embedding lifecycle

- This path is for callers that supply `plugins` and `pluginRpcContracts` directly. Chat uses the managed catalog path below.

```mermaid
sequenceDiagram
    participant Host as Embedding host
    participant Server as createPiServer
    participant Runtime as Plugin runtime
    participant Plugin as Host plugin entry

    Host->>Server: plugins and pluginRpcContracts
    Server->>Runtime: start()
    loop Explicit plugins in caller order
        Runtime->>Plugin: load host entry, then setup(ctx)
        Plugin->>Runtime: ctx.provide(contract, handlers)
        opt Plugin owns disposable resources
            Plugin->>Runtime: ctx.onCleanup(callback)
        end
    end
    Runtime->>Runtime: Check required contracts
    alt Activation succeeds
        Runtime-->>Server: Ready
        Server->>Server: Construct RPC, HTTP and WebSocket resources
        Server-->>Host: Ready server
        Host->>Host: Listen on configured address
        Host->>Server: close()
        Server->>Server: Close transport and HTTP listener
        Server->>Runtime: dispose()
        Runtime->>Runtime: Withdraw providers, abort activations
        Runtime->>Runtime: Run registered cleanups in reverse order
        Server->>Server: Dispose sessions
    else Activation fails
        Runtime->>Runtime: Withdraw providers and roll back cleanups
        Runtime-->>Server: Reject startup
        Server-->>Host: Reject without listening
    end
```

- Activation and RPC exposure are separate: a registered provider is remotely callable only when its contract is allowlisted.
- Host activation is server-scoped, not session-scoped. [Folder-opening RPC](../plugins/folder-opening/docs/architecture.md#browsing-over-rpc) shows invocation after readiness.

## Bundled catalog and management

```mermaid
sequenceDiagram
    participant Chat as Chat backend
    participant Catalog as Generated catalog
    participant Server as createPiServer
    participant Manager as Plugin manager
    participant Prefs as Plugin preferences
    participant UI as Browser Settings

    Chat->>Catalog: pluginCatalog entries
    Chat->>Server: pluginCatalog + preferences file
    Server->>Prefs: load desired enabled state
    Server->>Manager: definitions, metadata, desired, persist
    Manager->>Manager: start enabled plugins, isolating optional failures
    Server-->>Chat: Ready server
    UI->>Server: plugin.enable / disable / restart
    Server->>Prefs: persist accepted desired state
    Server->>Manager: reconcile, withdraw and clean up or activate
    Manager-->>Server: revisioned snapshot
    Server-->>UI: server.plugins to every initialized connection
```

- Discovery validates manifest metadata and declared exports without importing plugin code. Pi Server loads declarations when enabling or preflighting reload and registers RPC exposure only with activation. A failed plugin does not block management.
- For rebuild-capable entries, the manager stages and preflights the candidate under the lifecycle queue before stopping the old host activation. If replacement setup fails, it reactivates the previous declaration when cleanup permits. A successful activation publishes its browser build ID with the matching host generation.
- Saved desired state overrides bundled manifest defaults. The separate `PluginPreferenceStore` JSON file validates reads and merges writes atomically so unknown IDs survive removal and reintroduction. Disabling a plugin withdraws its callable providers.
- Attachment resolution dispatches through the current activation and rejects results from a stopped generation; no startup resolver is captured. Preferences remain server-instance scoped and affect every connected client.

## Native Pi session tools

- Managed host modules can return `sessionTools` from `createPlugin`. The [Server bridge](../packages/pi-server/src/plugins/session-tools.ts) passes Pi's native `registerTool` and `on` methods when the default Pi runtime loads or reloads its resources. Register tools during that callback and use unique names. Tools that interact with a browser view can define an allowlisted plugin RPC; [Files](../plugins/file-viewer/README.md#agent-access) is one example.
- The [activation-scoped session services](../packages/pi-sdk-typescript/src/plugins/plugin.ts) let tools queue relocation after the source work settles, start a fresh session with a kickoff, or look up a native session's live public incarnation ID. Plugins own target validation and confirmation; use the activation signal to abandon delayed work.
- Disable or host-plugin reload revokes old tool calls and pending session actions that have not started. Existing tool names refresh on session reload without interrupting an active turn. Running sessions and applied changes are not undone.

## Integration details

- [Chat backend](../packages/pi-chat/src/host/index.ts) awaits `createPiServer` before installing routes or listening.
- Pi Server ships no default plugin list. Chat supplies its bundled catalog and a [trusted local discovery callback](plugin-development.md#add-a-plugin-while-chat-is-running) for startup and manual rescan. Direct embeddings can instead supply one-shot `plugins` and an RPC allowlist.
- Host activations are server-scoped and initial startup precedes HTTP/WebSocket construction. Required startup failures roll back; managed activation failures are reported per plugin. Server actions are available after readiness, not during setup.
- Attachments use the same allowlisted RPC and a manager-owned resolver dispatch. Generic `sessionKey`/`readMessageImage` services resolve public runtime IDs; Server has no attachment-package dependency. Native Pi history retains sent bytes; snapshots carry only image indices/MIME types.
- Server close owns transport, plugin and session teardown; Chat owns its injected logger and shutdown signals; its detached lifecycle helper owns managed child records.
- Session-level Pi extensions remain distinct from server-scoped plugin activation.
- Host runtime implementation/tests belong to [Pi Server](../packages/pi-server/README.md), not Chat. See its [lifecycle guide](../packages/pi-server/docs/PLUGINS.md).
- Catalogs declare each plugin's exposed contracts instead of Chat naming them. Negotiated, server-scoped `plugin.call` uses `/ws`; only allowlisted contracts/revisions/methods are callable. Provider validation and sanitized RPC errors remain Server-owned.
- [OS file opening](../plugins/file-opening/README.md) stays host-only in Chat's catalog and enabled by default. Chat does not import its public browser actions. [Transcript file links](plugins.md#transcript-file-links) use the in-app viewer bridge instead, with no OS fallback.
- [Folder browsing](../plugins/folder-opening/docs/architecture.md#browsing-over-rpc) has dedicated host and browser catalog entries. The plugin owns the picker and its allowlisted RPC; Chat supplies generic session creation/navigation and focus capabilities.
- The browser lazily loads enabled web entries, never host entries. Endpoint-scoped preferences and revisioned snapshots reconcile plugin roots without remounting chat. For rebuilt pairs, Chat serves a revisioned browser module from its own origin; the module shares React and Mantine with the shell. Clients suspend the old contribution before binding the new one. Startup failure requests a rollback conditional on that build still being current.
- Desktop launch passes the configured checkout to the managed host separately from the desktop snapshot. Staged outputs live only for that server process. See [development reload](plugin-development.md#rebuild-a-bundled-plugin-while-chat-is-running) for build prerequisites and limits.
