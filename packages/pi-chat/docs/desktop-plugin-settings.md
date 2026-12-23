# Desktop plugin settings

- In the macOS app, open **Settings → Plugins** and click **Configure Kaneo** (gear). Enter the Kaneo server URL and API key, save, then choose **Pi → Restart Server**. Use HTTPS except for local test servers.
- Reopen the gear to replace or remove the configuration. The saved key is never displayed; changing the URL requires entering a key again. A missing or locked Keychain entry does not block Pi Chat startup; unlock Keychain or enter the key again, then restart.
- Saving or removing settings never restarts the server by itself. Existing runs use the previous settings until restart; the existing restart confirmation still applies. An external server cannot be configured from the desktop app.
- If updating an existing install, quit the app, run `npm run desktop:install` once to update the native shell, reopen it, then use **Pi → Rebuild & Restart** to update the workspace. Subsequent launches and restarts do not need Terminal. macOS may ask you to allow Keychain access again after reinstalling the development app.

## For plugin authors

- A bundled host plugin can declare `piPlugin.settings` in its package manifest: an ordered array of up to 12 `{ id, label, type }` fields, where the type is `url`, `text`, `secret`, or `boolean`. Field IDs are unique lower-camel identifiers. String fields are required; booleans start off. Schemas contain no values or credentials.
- The build emits a data-only settings catalog. The desktop shell uses the catalog for the running build; WebKit can request a native sheet by plugin ID and receive status only, not field values. Browser-only and externally installed host packages do not yet contribute desktop settings.
- Non-secret values are stored in macOS app preferences and secrets in Keychain, scoped to the checkout, port and plugin. The detached launch controller passes the values through private process IPC and a startup pipe, not argv, the server environment, or lifecycle state files. The server calls each plugin’s `createPlugin(services, settings?)` with that plugin’s settings only. This is data scoping, not isolation between trusted plugins in the same process.
