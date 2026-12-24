# Desktop plugin settings

- In the macOS app, open **Settings → Plugins** and click **Configure Kaneo** (gear). Enter the server URL and API key, save, then click **Reload Kaneo** and confirm. Use HTTPS except for local test servers.
- Reopen the gear to replace or remove the configuration. The saved key is never displayed; changing the URL requires entering a key again. If Keychain is locked, unlock it or enter the key again, then retry Reload. Reload does not stop the current plugin if the saved key cannot be read.
- Saving or removing settings leaves changes pending until a successful plugin reload or the next server start. Reload affects only that plugin and keeps chats open. If the plugin is disabled, enable it before reloading. External servers remain configured by their original launcher.
- If updating an existing install, quit the app, run `npm run desktop:install` once to update the native shell, reopen it, then use **Pi → Rebuild & Restart** to update the workspace. Subsequent launches and restarts do not need Terminal. macOS may ask you to allow Keychain access again after reinstalling the development app.

## For plugin authors

- A bundled host plugin can declare `piPlugin.settings` in its package manifest: an ordered array of up to 12 `{ id, label, type }` fields, where the type is `url`, `text`, `secret`, or `boolean`. Field IDs are unique lower-camel identifiers. String fields are required; booleans start off. Schemas contain no values or credentials.
- The build emits a data-only settings catalog. The desktop shell uses the catalog for the running build; WebKit can request a native sheet by plugin ID and receive status only, not field values. Browser-only and externally installed host packages do not yet contribute desktop settings.
- Non-secret values live in app preferences and secrets in Keychain, scoped to the checkout, port and plugin. Launch uses private process IPC and a startup pipe. Reload sends one plugin’s values to the managed server’s owner-only Unix socket. Neither path passes secrets through WebKit, public RPC, argv, the server environment or state files.
- The server passes only that plugin’s settings to `createPlugin(services, settings?)`. The reload receipt records the revision only after activation succeeds; it does not verify that the upstream service accepts the credentials. This is data scoping, not isolation between trusted plugins in the same process.
