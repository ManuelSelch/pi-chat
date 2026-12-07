# Plugin Settings

- Revision: 2. Review status: approved.
- Goal: manage bundled plugins from the existing right-hand Settings drawer without redesigning unrelated settings.
- Layout: retain feature preferences, backend and version sections; add compact Plugins rows with scope, switch, status and icon-only restart/retry. Narrow screens use the same drawer flow.
- Interaction: server-wide disable/restart requires confirmation; local browser toggles act immediately. Pending operations lock controls; failed enabled plugins remain enabled with retry and an error. Disabled rows remain visible.
- Preserved journeys: feature preferences remain distinct from whole-plugin enablement; Chimes preferences disappear when inactive but retain their value; chat stays available with all plugins disabled.
- New journeys: server-wide consequences, unsent-work/dependent blockers, disconnected host controls, activation failure and restart of bundled code. No updated-code reload or install UI.
- Direct states: ?state=normal, disabled, error, draft, dependent, disconnected, busy. The outer state selector is review-only; dependent uses a hypothetical Example integration for a generic dependency blocker.
- Simulated: local React state, delayed operations, static server address/count; no actual plugins, backend, persistence, distributed draft checks or runtime cleanup. Remote stops must retain drafts in production, not silently discard them.
- Confirmation copy: actions are simply Disable and Restart; body text states the shared-client scope without extra settings-retention or updated-code explanations. Behavior is unchanged.
- Motion: standard Mantine drawer/modal transitions only.
- Review: open Settings; toggle Browser/Chimes; disable or restart a server plugin; use direct states for failure/blockers. Agentation supports local annotation copy/paste without a server.
- Approval evidence: user explicitly said “approved. implement” for revision 2. Managed mockup preview stopped before production work.
