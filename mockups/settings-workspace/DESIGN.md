# Settings workspace (PIC-26)

- Revision 1, section-navigation variant. Status: approved for implementation. The user replied “approved” to the revision 1 preview handoff.
- Replace the Settings modal with a full workspace page. A dedicated header has a Back action; a vertical section rail switches to horizontal section navigation on narrow screens.
- Preferences, Plugins and Server each get a dedicated content area; the existing build identifier stays in the navigation footer. Preserve existing workspace Settings entry points and controls; this mockup does not represent every plugin or lifecycle state.
- Back returns to the same conversation with its draft and open panel. Production must preserve these for in-app navigation, including section changes. Exact route/history wiring is not implemented here.
- Plugins retains management and provides a place for agent access. No agent-access controls are in this slice.
- Review states: Settings open (Preferences), Conversation with draft (Files panel open), Server disconnected (Server). The shared toolbar resets prototype state when changing review states.
- Fake in-memory settings, plugin and connection responses. No network, persistence, real reload, or backend. Settings effects like server reload intentionally retain their existing production semantics.
