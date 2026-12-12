# Plugin discovery and reload

- Revision 4: approved. User said “approved. implement” for Plugins settings, revision 4. Managed preview stopped before production work. Match the production workspace modal: Settings header, Preferences, Plugins, Server, and version footer. Use current bundled rows. Icon-only rescan and the existing per-row refresh icon; no active count, disabled badge, scope text on rows, or rescan success message.
- **Rescan plugins** discovers configured host-only packages without touching active plugins. New rows start with the toggle off. Duplicate IDs fail without replacing bundled plugins.
- **Reload** replaces the old Restart label. Keeps server-wide confirmation and uses the latest build for that row. A failed preflight keeps the previous activation running.
- Preview states: Normal, Rescan error, Reload error. Reload error applies to the newly discovered Build notes plugin.
- Simulated: no config reading, code loading, real server, or chat session. No plugin overrides, fresh web assets, or automatic reload.
