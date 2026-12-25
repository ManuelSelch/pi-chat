# Plugin development tooling

- Each `plugins/<name>` directory with a `package.json` is an npm workspace via `plugins/*`. Keep its identity, exports, dependencies and standard scripts local; discovery derives catalog metadata from the manifest rather than a central registration list.
- [Shared configuration](../config/plugins/) owns TypeScript, test-typecheck, Vitest and ESLint defaults. Plugin configs extend/import them; UI plugins retain their React types and DOM test setup.
- Plugin web and browser activity modules use the [same two React Hooks lint rules as Chat](../config/react-hooks.mjs). Host and contract modules keep the standard TypeScript checks.
- TypeScript `${configDir}` keeps source/output paths local to the consuming plugin. Production builds exclude colocated tests; test typechecks include them without emitting files.
- [Shared cleanup](../scripts/clean-dist.mjs) removes only the invoking workspace's `dist/`. Local package scripts still run from their workspace directory.
- [Artifact verification](../scripts/verify-plugin-package.mjs) checks every declared export/type/condition against `npm pack` contents and rejects source/test leakage. Local verification scripts retain feature-specific assertions and runtime entry checks.
- [Plugin discovery](../scripts/plugin-workspaces.mjs) orders declared plugin dependencies before consumers and rejects duplicate names/cycles. Root build runs SDK, plugins, then Server; lint, test, typecheck, artifact and watch commands reuse discovery.
- Each plugin declares one `piPlugin` manifest field: `{ id, name, description, defaultEnabled, order?, host?, web? }`. Entries are dedicated export specifiers (for example `"./catalog/host"`) resolved to compiled `./dist/` imports; discovery never imports plugin code.
- `catalog/host.ts` exports `createPlugin(services)` returning `{ plugin, rpcContracts, resolveAttachments?, sessionTools? }`; `catalog/web.ts` exports the browser `plugin` declaration. These are the only entries discovery and the embedding application consume.
- [Catalog generation](../scripts/plugin-catalog.mjs) validates metadata, rejects duplicate IDs or missing exports, orders presentation independently of build dependencies, and writes the generated host/web catalogs atomically. Only declared environment entries are imported, so host code never enters browser output; the browser catalog also carries host-only metadata, letting Settings list and toggle host plugins that have no UI.
- [Generated catalogs](../packages/pi-make/src/generated/) are disposable and excluded from Git; `generate:plugins` runs before dev, build, typecheck and tests. Chat's plugin dependency section and lockfile links derive from discovered packages instead of a hand-maintained list.
- Bundled catalog generation scans this repository's workspaces, never opened chat projects. Catalog, shell and shared dependency changes still need a normal build and restart.
- For agent-callable tools, use the managed [session tools hook](plugin-runtime.md#native-pi-session-tools). [Worktrees](../plugins/worktrees/src/catalog/host.ts) supplies native Pi tools without adding a wire contract.

## Add a plugin while Chat is running

- Build the plugin in its own checkout. Use a host-only ESM package (`"type": "module"`) with the existing `piPlugin` metadata and a host import export ending in `.js` under `dist/`. Install the plugin's dependencies in its checkout first.
- Add the package directory to a JSON array in `~/.pi/agent/pi-chat/plugin-sources.json`, e.g. `["/path/to/build-notes"]`. Relative paths resolve from the config file. `PI_CHAT_PLUGIN_SOURCES` can select an alternate file. These directories are trusted code running with the Chat host's permissions.
- Click the folder-search icon **Rescan plugins** in **Settings → Plugins**, then switch the new row on. Rescan is additive and rejects duplicate IDs, including bundled browser-only plugins. It does not activate plugins. Removing a source takes effect on the next server start; disable it first to stop it now.
- For local host-only packages, **Reload** uses the existing compiled files. **Rebuild & reload** first runs the package's declared build script. Local host-only builds are staged under the package's `node_modules/.cache/`.

## Rebuild a bundled plugin while Chat is running

- Run `npm ci` and `npm run build:packages` in the trusted development checkout to prepare build dependencies. Desktop uses its configured checkout; other launches use the running workspace by default or the operator's `PI_CHAT_PLUGIN_CHECKOUT` override.
- Open that server's own web app or macOS app and choose **Settings → Plugins → Reload → Rebuild & reload**. The build copies only the selected source package (including uncommitted changes), then stages its host and browser output together. It does not write into the checkout's `dist` or the desktop snapshot.
- **Reload** on a paired plugin reactivates the currently selected pair. A successful **Rebuild & reload** refreshes the plugin UI in place; the selected conversation, draft and active run stay in the shell. New or reconnected clients load the same pair while that server is running.
- Check the server logs on build or host activation failure, or the browser console if the new UI fails to start. Chat retains or restores the previous pair when it can cleanly tear down and reactivate the previous host code. If host cleanup or rollback fails, check logs and restart the server before retrying.
- This is development tooling for bundled plugins with a host entry and a build script. Browser-only packages, externally configured browser UI, shared dependency changes and server restarts do not use the staged pair.
