# Plugin host integration

## Host lifecycle

```mermaid
sequenceDiagram
    participant Chat as Chat backend
    participant Server as createPiServer
    participant Runtime as Plugin runtime
    participant Plugin as Host plugin entry

    Chat->>Server: plugins and pluginRpcContracts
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
        Server-->>Chat: Ready server
        Chat->>Chat: Listen on configured address
        Chat->>Server: close()
        Server->>Server: Close transport and HTTP listener
        Server->>Runtime: dispose()
        Runtime->>Runtime: Withdraw providers, abort activations
        Runtime->>Runtime: Run registered cleanups in reverse order
        Server->>Server: Dispose sessions
    else Activation fails
        Runtime->>Runtime: Withdraw providers and roll back cleanups
        Runtime-->>Server: Reject startup
        Server-->>Chat: Reject without listening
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

- Discovery is data-only: the Chat host validates catalog metadata and declared entries without evaluating plugin code. Pi Server loads declarations when enabling or preflighting reload, and registers RPC exposure only with activation. One broken package does not take down management.
- Desired state comes from a dedicated `PluginPreferenceStore` JSON file, separate from Pi session settings. Reads validate; writes merge atomically so unknown IDs survive removal and reintroduction. Activated contracts build the RPC allowlist, so disabling a plugin withdraws its RPC exposure.
- Attachment resolution dispatches through the current activation and rejects results from a stopped generation; no startup resolver is captured. Preferences remain server-instance scoped and affect every connected client.

## Integration details

- [Chat backend](../packages/pi-chat/src/host/index.ts) awaits `createPiServer` before installing routes or listening.
- Pi Server accepts an explicit `pluginCatalog` and optional discovery callback (or one-shot `plugins` for direct embeddings). Chat provides the bundled catalog and [trusted local sources](plugin-development.md#add-a-plugin-while-chat-is-running). The callback supplies metadata at startup and on manual rescan; it owns filesystem policy, not lifecycle.
- Startup precedes HTTP/WebSocket construction; failure rolls back rather than exposing a partially ready server. Server actions are available after readiness, not during setup. Optional plugin activation failures are reported per plugin instead of rejecting readiness.
- Attachments use the same allowlisted RPC and a manager-owned resolver dispatch. Generic `sessionKey`/`readMessageImage` services resolve public runtime IDs; Server has no attachment-package dependency. Native Pi history retains sent bytes; snapshots carry only image indices/MIME types.
- Server close owns transport, plugin and session teardown; Chat owns its injected logger and shutdown signals; its detached lifecycle helper owns managed child records.
- Session-level Pi extensions remain distinct from server-scoped plugin activation.
- Host runtime implementation/tests belong to [Pi Server](../packages/pi-server/README.md), not Chat. See its [lifecycle guide](../packages/pi-server/docs/PLUGINS.md).
- Catalogs declare each plugin's exposed contracts instead of Chat naming them. Negotiated, server-scoped `plugin.call` uses `/ws`; only allowlisted contracts/revisions/methods are callable. Provider validation and sanitized RPC errors remain Server-owned.
- File-opening keeps its host contract and filesystem behavior in [its package](../plugins/file-opening/README.md); transcript links are bound to the first available plugin `useFileLink` capability, which the file viewer implements in its own panel. The shell bridges that hook into the viewer's provider, so file navigation never requires plugin providers to wrap the shell.
- Folder browsing uses one package import with [runtime-specific folder-opening definitions](../plugins/folder-opening/docs/architecture.md#loading-and-injection): Node resolves the host provider; the browser resolves only UI contributions before rendering. RPC exposure remains explicitly allowlisted; Chat supplies generic session creation/navigation and focus capabilities; the plugin owns picker state and contributes its UI through the [browser composition](plugins.md#browser-contributions). Browsing errors remain actionable and requests can be cancelled locally.
- Browser startup loads only declared web entries, lazily and per plugin, and never activates host entries. The browser manager owns endpoint-scoped enablement for browser-only plugins and suspends UI for host plugins that are stopped or unavailable. Revisioned server snapshots include discovered host-only plugins; these entries never execute browser code.
