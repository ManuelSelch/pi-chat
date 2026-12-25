# Reload UI

- **Review:** Revision 2, Pi menu, approved in chat after adding the frontend rebuild. This is a browser approximation of the native menu.
- **Placement:** **Pi → Reload UI**, separate from **Restart Server** and **Rebuild & Restart**.
- **Success:** Build the frontend from the configured checkout, including uncommitted changes on disk. Keep the current window usable during the build. Reload only after success, opening the same conversation on the same server. Unsent drafts and transient UI state may reset.
- **Failure:** Keep the previous UI and the current conversation in place. Show that the build failed without reloading or restarting anything.
- **Availability:** Available for the desktop-managed server. Disabled while stopped or during an overlapping lifecycle action, and hidden for external servers. No changes to existing start, stop, restart, or rebuild-and-restart behavior.
- **Limits:** The preview uses fake data, a timer, and a simulated build failure. It does not touch the running app or server.
