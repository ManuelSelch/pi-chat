# Desktop plugin settings

- **Review:** Revision 2, `desktop-kaneo` / `plugin-settings`, approved by the user in chat after review. Supersedes the unapproved Server-section concept.
- **Scope:** Shared persistent settings declared by desktop-managed plugins, with Kaneo as the first adopter. Settings → Plugins shows a gear only on rows for plugins declaring settings. Server retains status and logs.
- **Storage intent:** Non-secret fields in app-owned settings; secrets in macOS Keychain. The gear opens a native sheet; the web UI never receives the key. Delivery and the plugin declaration contract require implementation design; no shared environment containing all plugin credentials.
- **Kaneo flow:** Save, replace or remove configuration through its gear; apply through existing **Pi → Restart Server**, including its confirmation rules. Changing the URL requires entering a key again. External servers retain launcher-owned configuration.
- **Mock only:** The browser dialog approximates the native sheet. Only a sample key can be entered. No persistence, Keychain, network calls or server restart. Reload and enable controls are visual context only; existing production behavior is unchanged. Toolbar state changes reset local interactions.
