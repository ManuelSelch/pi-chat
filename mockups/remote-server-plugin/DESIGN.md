# Saved Servers plugin

- **Revision:** 1 / quick-open / approved in chat.
- **Goal:** Keep one workspace and host per connection while making saved-server UI optional.
- **Changed:** Remove the dedicated sidebar switcher and header badge. **Quick Open → Switch server…** opens the plugin's host picker, marks the active connection, and offers **Add server…**.
- **Recovery:** **Back to This Mac** is available in Quick Open when using another server and on the unreachable screen. It connects to the original workspace server even if the plugin isn't available. No automatic fallback.
- **Preserved:** Confirm before discarding drafts; sessions keep running on their host; project groups and **Open folder…** still follow the selected server. No clone flow or session migration.
- **Review:** Try the Switch server command, then use the review toolbar's **Plugin disabled while remote is unreachable** state. Back to This Mac still works; the switcher command is absent.
- **Prototype only:** Sample data, local UI state, and simulated connections. The [approved sidebar version](../remote-servers/DESIGN.md) remains unchanged.
